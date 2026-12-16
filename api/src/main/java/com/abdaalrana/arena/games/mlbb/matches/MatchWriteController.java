package com.abdaalrana.arena.games.mlbb.matches;

import java.util.UUID;

import jakarta.validation.Valid;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.LiveMatchDto;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.MatchDto;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.CreateMatchRequest;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.StartMatchRequest;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.UpdateMatchRequest;

@RestController
@RequestMapping("/v1/mlbb/leagues/{leagueId}/matches")
public class MatchWriteController {

    private final MatchWriteService service;

    public MatchWriteController(MatchWriteService service) {
        this.service = service;
    }

    /**
     * Saves a match in the current season. Idempotency-Key (a UUID the phone generates once per
     * match) makes retries safe: the same key returns the same match with 200 instead of 201.
     */
    @PostMapping
    public ResponseEntity<MatchDto> create(@PathVariable Long leagueId,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @Valid @RequestBody CreateMatchRequest body,
            @AuthenticationPrincipal AuthUser user) {
        UUID key = parseKey(idempotencyKey);
        MatchWriteService.Saved saved;
        try {
            saved = service.create(leagueId, body, key, user);
        } catch (DataIntegrityViolationException race) {
            // Two parallel retries with one key: the loser returns what the winner saved.
            saved = service.findByKey(leagueId, key);
        }
        return ResponseEntity.status(saved.created() ? HttpStatus.CREATED : HttpStatus.OK).body(saved.match());
    }

    /** Start on Face-off: everyone sees the match as being played, until it's saved or left. */
    @PutMapping("/live")
    public LiveMatchDto start(@PathVariable Long leagueId, @Valid @RequestBody StartMatchRequest body,
            @AuthenticationPrincipal AuthUser user) {
        return service.start(leagueId, body, user);
    }

    /** Left without saving: takes down the match this person started. */
    @DeleteMapping("/live")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void stop(@PathVariable Long leagueId, @AuthenticationPrincipal AuthUser user) {
        service.stop(leagueId, user);
    }

    @DeleteMapping("/{matchId}/undo")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void undo(@PathVariable Long leagueId, @PathVariable Long matchId, @AuthenticationPrincipal AuthUser user) {
        service.undo(leagueId, matchId, user);
    }

    @PatchMapping("/{matchId}")
    @PreAuthorize("hasRole('ADMIN')")
    public MatchDto update(@PathVariable Long leagueId, @PathVariable Long matchId,
            @Valid @RequestBody UpdateMatchRequest body, @AuthenticationPrincipal AuthUser user) {
        return service.update(leagueId, matchId, body, user);
    }

    @DeleteMapping("/{matchId}")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long leagueId, @PathVariable Long matchId, @AuthenticationPrincipal AuthUser user) {
        service.delete(leagueId, matchId, user);
    }

    private static UUID parseKey(String value) {
        try {
            return UUID.fromString(value.trim());
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("BAD_IDEMPOTENCY_KEY", "Idempotency-Key must be a UUID.");
        }
    }
}
