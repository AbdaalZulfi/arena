package com.abdaalrana.arena.accounts;

import java.time.Clock;
import java.util.Map;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.accounts.AccountDtos.AccountDto;
import com.abdaalrana.arena.accounts.AccountDtos.SaveAccountRequest;
import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.GameModule;
import com.abdaalrana.arena.games.GameModules;
import com.abdaalrana.arena.users.UserRepository;

/**
 * A player's tag in one game (PLAN.md 11 step 5): one per user per game, set by the player or the
 * admin. Core and game-agnostic: the game module validates its own fields. Changing the tag drops any
 * game sign-in made with the old one. Tags never appear in public reads, events or logs.
 */
@RestController
public class AccountController {

    private final GameAccountRepository accounts;
    private final UserRepository users;
    private final GameModules modules;
    private final EventLog events;
    private final JdbcClient jdbc;
    private final Clock clock;

    public AccountController(GameAccountRepository accounts, UserRepository users, GameModules modules, EventLog events,
            JdbcClient jdbc, Clock clock) {
        this.accounts = accounts;
        this.users = users;
        this.modules = modules;
        this.events = events;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @GetMapping("/v1/accounts/{gameId}/{userId}")
    @Transactional(readOnly = true)
    public AccountDto get(@PathVariable String gameId, @PathVariable Long userId, @AuthenticationPrincipal AuthUser me) {
        GameModule module = access(gameId, userId, me);
        GameAccount a = accounts.findByUserIdAndGameId(userId, gameId).orElseThrow(() -> ApiException.notFound("Game account"));
        return dto(a, module);
    }

    @PutMapping("/v1/accounts/{gameId}/{userId}")
    @Transactional
    public AccountDto save(@PathVariable String gameId, @PathVariable Long userId, @Valid @RequestBody SaveAccountRequest body,
            @AuthenticationPrincipal AuthUser me) {
        GameModule module = access(gameId, userId, me);
        String externalId = module.accountExternalId(body.fields());
        accounts.findByGameIdAndExternalId(gameId, externalId)
                .filter(other -> !other.getUserId().equals(userId))
                .ifPresent(other -> {
                    String owner = users.findById(other.getUserId()).map(u -> u.getName()).orElse("someone else");
                    throw ApiException.conflict("ACCOUNT_TAKEN", "That game account is already saved for " + owner + ".");
                });
        GameAccount a = accounts.findByUserIdAndGameId(userId, gameId).orElseGet(GameAccount::new);
        boolean changed = !externalId.equals(a.getExternalId());
        if (changed) {
            a.setUserId(userId);
            a.setGameId(gameId);
            a.setExternalId(externalId);
            a.setStatus("unlinked");
            a.setDisplayName(null);
            a.setRank(null);
            a.setAvatarUrl(null);
            a.setLinkedAt(clock.instant());
            accounts.saveAndFlush(a);
            // A game sign-in belongs to the old tag: drop it (the session column is never mapped).
            jdbc.sql("update game_accounts set session_enc = null, session_expires_at = null where id = :id")
                    .param("id", a.getId()).update();
            events.record(null, me.id(), "accounts.updated", Map.of("userId", userId, "gameId", gameId));
        }
        return dto(a, module);
    }

    @DeleteMapping("/v1/accounts/{gameId}/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void remove(@PathVariable String gameId, @PathVariable Long userId, @AuthenticationPrincipal AuthUser me) {
        access(gameId, userId, me);
        accounts.findByUserIdAndGameId(userId, gameId).ifPresent(a -> {
            accounts.delete(a);
            events.record(null, me.id(), "accounts.updated", Map.of("userId", userId, "gameId", gameId));
        });
    }

    /** The player themself or the admin, for a real user and a game with a module. */
    private GameModule access(String gameId, Long userId, AuthUser me) {
        if (!me.isAdmin() && !me.id().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "You can only change your own game accounts.");
        }
        if (!users.existsById(userId)) throw ApiException.notFound("User");
        return modules.find(gameId).orElseThrow(() -> ApiException.notFound("Game"));
    }

    private static AccountDto dto(GameAccount a, GameModule module) {
        return new AccountDto(a.getGameId(), module.accountFields(a.getExternalId()), a.getStatus(), a.getDisplayName(), a.getRank(),
                a.getLinkedAt());
    }
}
