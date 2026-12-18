package com.abdaalrana.arena.tournaments;

import java.util.List;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.tournaments.TournamentDtos.CrownRequest;
import com.abdaalrana.arena.tournaments.TournamentDtos.NextTournamentDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.TitleHoldDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentDto;

/**
 * Tournaments and titles (PLAN.md 3.9, 6). Reads are public; players join and leave themselves;
 * the admin announces, starts, crowns and cancels.
 */
@RestController
public class TournamentController {

    private final TournamentService service;

    public TournamentController(TournamentService service) {
        this.service = service;
    }

    @GetMapping("/v1/leagues/{leagueId}/tournaments")
    public List<TournamentDto> list(@PathVariable Long leagueId) {
        return service.list(leagueId);
    }

    /** Every finished tournament you played, newest first, however old (your recaps). Only yours. */
    @GetMapping("/v1/me/leagues/{leagueId}/tournaments/played")
    public List<TournamentDto> played(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId) {
        return service.played(leagueId, user.id());
    }

    /** Whether the next tournament announced will be a title fight or for a new title (PLAN.md 3.9). */
    @GetMapping("/v1/leagues/{leagueId}/tournaments/next")
    public NextTournamentDto next(@PathVariable Long leagueId) {
        return service.next(leagueId);
    }

    /** Your rematches after a title lost to a Challenge (only yours). */
    @GetMapping("/v1/me/leagues/{leagueId}/rematches")
    public TournamentDtos.RematchesDto rematches(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId) {
        return service.rematches(leagueId, user.id());
    }

    /** Your one rematch for a title you lost to a Challenge: a best of 3 against its holder, live at once. */
    @PostMapping("/v1/me/leagues/{leagueId}/rematches/{rematchId}")
    public TournamentDto rematch(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @PathVariable Long rematchId) {
        return service.rematch(leagueId, rematchId, user);
    }

    @GetMapping("/v1/leagues/{leagueId}/tournaments/{id}")
    public TournamentDto get(@PathVariable Long leagueId, @PathVariable Long id) {
        return service.get(leagueId, id);
    }

    /** Every hold of every title in the league: current holders first. */
    @GetMapping("/v1/leagues/{leagueId}/titles")
    public List<TitleHoldDto> titles(@PathVariable Long leagueId) {
        return service.holds(leagueId);
    }

    @PostMapping("/v1/leagues/{leagueId}/tournaments")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public TournamentDto announce(@PathVariable Long leagueId, @AuthenticationPrincipal AuthUser user) {
        return service.announce(leagueId, user);
    }

    @PostMapping("/v1/leagues/{leagueId}/tournaments/{id}/start")
    @PreAuthorize("hasRole('ADMIN')")
    public TournamentDto start(@PathVariable Long leagueId, @PathVariable Long id, @AuthenticationPrincipal AuthUser user) {
        return service.start(leagueId, id, user);
    }

    @PostMapping("/v1/leagues/{leagueId}/tournaments/{id}/crown")
    @PreAuthorize("hasRole('ADMIN')")
    public TournamentDto crown(@PathVariable Long leagueId, @PathVariable Long id, @Valid @RequestBody CrownRequest body,
            @AuthenticationPrincipal AuthUser user) {
        return service.crown(leagueId, id, body.championId(), user);
    }

    @PostMapping("/v1/leagues/{leagueId}/tournaments/{id}/cancel")
    @PreAuthorize("hasRole('ADMIN')")
    public TournamentDto cancel(@PathVariable Long leagueId, @PathVariable Long id, @AuthenticationPrincipal AuthUser user) {
        return service.cancel(leagueId, id, user);
    }

    @PostMapping("/v1/leagues/{leagueId}/tournaments/{id}/join")
    public TournamentDto join(@PathVariable Long leagueId, @PathVariable Long id, @AuthenticationPrincipal AuthUser user) {
        return service.join(leagueId, id, user);
    }

    @PostMapping("/v1/leagues/{leagueId}/tournaments/{id}/leave")
    public TournamentDto leave(@PathVariable Long leagueId, @PathVariable Long id, @AuthenticationPrincipal AuthUser user) {
        return service.leave(leagueId, id, user);
    }
}
