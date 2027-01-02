package com.abdaalrana.arena.tournaments;

import java.util.List;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.tournaments.TournamentDtos.CrownRequest;
import com.abdaalrana.arena.tournaments.TournamentDtos.LiveSeriesDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.NextTournamentDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.PastTournamentsDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.PresenceRequest;
import com.abdaalrana.arena.tournaments.TournamentDtos.TitleHoldDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentDto;

/**
 * Tournaments and titles (PLAN.md 3.9, 6). Reads are public; players join and leave themselves;
 * the admin announces, starts, crowns and cancels.
 */
@RestController
public class TournamentController {

    private final TournamentService service;
    private final SeriesPresence presence;

    public TournamentController(TournamentService service, SeriesPresence presence) {
        this.service = service;
        this.presence = presence;
    }

    /** You opened or left one of your matches: everyone sees it's being played, and can watch it. */
    @PutMapping("/v1/me/leagues/{leagueId}/series/{seriesId}/presence")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void presence(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @PathVariable Long seriesId,
            @RequestBody PresenceRequest body) {
        presence.set(leagueId, seriesId, body.here(), user.id());
    }

    /** The matches being played right now: those with a player at them (signed in only). */
    @GetMapping("/v1/me/leagues/{leagueId}/series/live")
    public List<LiveSeriesDto> live(@PathVariable Long leagueId) {
        return presence.live(leagueId);
    }

    @GetMapping("/v1/leagues/{leagueId}/tournaments")
    public List<TournamentDto> list(@PathVariable Long leagueId) {
        return service.list(leagueId);
    }

    /** The league's past tournaments, a page at a time, however old: the latest to end first. before: the last page's next. */
    @GetMapping("/v1/leagues/{leagueId}/tournaments/past")
    public PastTournamentsDto past(@PathVariable Long leagueId, @RequestParam(required = false) Long before,
            @RequestParam(required = false) Integer limit) {
        return service.past(leagueId, before, limit);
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

    /** A Challenge waiting for its other title: the holder picks which of the challenger's they play for. */
    @PostMapping("/v1/leagues/{leagueId}/tournaments/{id}/stake")
    public TournamentDto stake(@PathVariable Long leagueId, @PathVariable Long id, @Valid @RequestBody TournamentDtos.StakeRequest body,
            @AuthenticationPrincipal AuthUser user) {
        return service.stake(leagueId, id, body.titleId(), user);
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

    /** The next tournament now, without waiting out the break: what Arena would announce by itself. */
    @PostMapping("/v1/leagues/{leagueId}/tournaments/next")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public TournamentDto announceNow(@PathVariable Long leagueId, @AuthenticationPrincipal AuthUser user) {
        return service.announceNow(leagueId, user);
    }

    @PostMapping("/v1/leagues/{leagueId}/tournaments/{id}/start")
    @PreAuthorize("hasRole('ADMIN')")
    public TournamentDto start(@PathVariable Long leagueId, @PathVariable Long id, @AuthenticationPrincipal AuthUser user) {
        return service.start(leagueId, id, user);
    }

    /** Starts a live tournament over, while nobody has played in it: the same title and players, everything drawn again. */
    @PostMapping("/v1/leagues/{leagueId}/tournaments/{id}/restart")
    @PreAuthorize("hasRole('ADMIN')")
    public TournamentDto restart(@PathVariable Long leagueId, @PathVariable Long id, @AuthenticationPrincipal AuthUser user) {
        return service.restart(leagueId, id, user);
    }

    /** Lucky Lives: throws your dice, once. Your lives are drawn by this call; asking again answers the same. */
    @PostMapping("/v1/leagues/{leagueId}/tournaments/{id}/roll")
    public TournamentDto rollLives(@PathVariable Long leagueId, @PathVariable Long id, @AuthenticationPrincipal AuthUser user) {
        return service.rollLives(leagueId, id, user);
    }

    /** The Joust: calls your one Charge on a game of the last round, before you have seen your heroes for it. */
    @PostMapping("/v1/leagues/{leagueId}/tournaments/{id}/series/{seriesId}/charge")
    public TournamentDto charge(@PathVariable Long leagueId, @PathVariable Long id, @PathVariable Long seriesId, @AuthenticationPrincipal AuthUser user) {
        return service.charge(leagueId, id, seriesId, user);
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
