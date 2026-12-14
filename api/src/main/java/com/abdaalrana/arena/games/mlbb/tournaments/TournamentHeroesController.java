package com.abdaalrana.arena.games.mlbb.tournaments;

import jakarta.validation.Valid;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroDtos.BansDto;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroDtos.BansRequest;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroDtos.FaceOffHeroesDto;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroDtos.HandDto;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroDtos.LockRequest;

/**
 * Bans (public to read, admin to set), a player's own hand and lock (signed in, their series only),
 * and the Face-off heroes (signed in).
 */
@RestController
public class TournamentHeroesController {

    private final TournamentHeroes heroes;

    public TournamentHeroesController(TournamentHeroes heroes) {
        this.heroes = heroes;
    }

    @GetMapping("/v1/mlbb/leagues/{leagueId}/tournaments/{tournamentId}/bans")
    public BansDto bans(@PathVariable Long leagueId, @PathVariable Long tournamentId) {
        return new BansDto(tournamentId, heroes.bans(leagueId, tournamentId));
    }

    @PutMapping("/v1/mlbb/leagues/{leagueId}/tournaments/{tournamentId}/bans")
    @PreAuthorize("hasRole('ADMIN')")
    public BansDto setBans(@PathVariable Long leagueId, @PathVariable Long tournamentId, @Valid @RequestBody BansRequest body,
            @AuthenticationPrincipal AuthUser user) {
        return new BansDto(tournamentId, heroes.setBans(leagueId, tournamentId, body.heroIds(), user));
    }

    /** Signed in only (this prefix is otherwise public to read): it's the caller's private hand. */
    @GetMapping("/v1/mlbb/leagues/{leagueId}/series/{seriesId}/hand")
    public HandDto hand(@PathVariable Long leagueId, @PathVariable Long seriesId, @AuthenticationPrincipal AuthUser user) {
        return heroes.myHand(leagueId, seriesId, requireSignedIn(user));
    }

    @PostMapping("/v1/mlbb/leagues/{leagueId}/series/{seriesId}/hand/lock")
    public HandDto lock(@PathVariable Long leagueId, @PathVariable Long seriesId, @Valid @RequestBody LockRequest body,
            @AuthenticationPrincipal AuthUser user) {
        return heroes.lock(leagueId, seriesId, body.heroId(), requireSignedIn(user));
    }

    @GetMapping("/v1/mlbb/leagues/{leagueId}/series/{seriesId}/face-off")
    public FaceOffHeroesDto faceOff(@PathVariable Long leagueId, @PathVariable Long seriesId, @AuthenticationPrincipal AuthUser user) {
        requireSignedIn(user);
        return heroes.faceOff(leagueId, seriesId);
    }

    private static AuthUser requireSignedIn(AuthUser user) {
        if (user == null) throw new ApiException(org.springframework.http.HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Sign in first.");
        return user;
    }
}
