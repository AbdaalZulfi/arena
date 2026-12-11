package com.abdaalrana.arena.users;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthDtos.Me;
import com.abdaalrana.arena.auth.AuthService;
import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;

/** A signed-in player changes their own display name (Settings, PLAN.md 7). */
@RestController
public class MeController {

    public record NameRequest(@NotNull @Size(max = 60) String name) {
    }

    private final UserRepository users;
    private final PlayerNames names;
    private final AuthService auth;

    public MeController(UserRepository users, PlayerNames names, AuthService auth) {
        this.users = users;
        this.names = names;
        this.auth = auth;
    }

    @PutMapping("/v1/me/name")
    @Transactional
    public Me rename(@AuthenticationPrincipal AuthUser user, @Valid @RequestBody NameRequest body) {
        UserAccount account = users.findById(user.id()).orElseThrow(() -> ApiException.notFound("Player"));
        names.rename(account, body.name(), user.id());
        return auth.me(account);
    }
}
