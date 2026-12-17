package com.abdaalrana.arena.cards;

import java.util.List;

import jakarta.validation.Valid;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.cards.CardPlayDtos.CardPlayDto;
import com.abdaalrana.arena.cards.CardPlayDtos.ChallengeOptionsDto;
import com.abdaalrana.arena.cards.CardPlayDtos.ChallengeRequest;
import com.abdaalrana.arena.cards.CardPlayDtos.ChallengeResultDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentDto;
import com.abdaalrana.arena.tournaments.TournamentService;
import com.abdaalrana.arena.cards.CardPlayDtos.PlayRequest;
import com.abdaalrana.arena.cards.CardPlayDtos.PlayResultDto;
import com.abdaalrana.arena.cards.CardPlayDtos.RechargeRequest;
import com.abdaalrana.arena.cards.CardPlayDtos.RespondRequest;
import com.abdaalrana.arena.cards.CardPlayDtos.SeriesCardsDto;
import com.abdaalrana.arena.leagues.LeagueAccess;

/**
 * Playing power cards (PLAN.md 3.9): your cards in a tournament game (only yours), playing one, answering
 * one played on you, Recharge, and the cards played in a tournament (public).
 */
@RestController
public class CardPlayController {

    private final CardPlays plays;
    private final LeagueAccess access;
    private final TournamentService tournaments;

    public CardPlayController(CardPlays plays, LeagueAccess access, TournamentService tournaments) {
        this.tournaments = tournaments;
        this.plays = plays;
        this.access = access;
    }

    @GetMapping("/v1/me/leagues/{leagueId}/series/{seriesId}/cards")
    public SeriesCardsDto state(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @PathVariable Long seriesId) {
        access.requireLeague(leagueId);
        return plays.state(leagueId, seriesId, user.id());
    }

    @PostMapping("/v1/me/leagues/{leagueId}/series/{seriesId}/cards/{key}/play")
    public PlayResultDto play(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @PathVariable Long seriesId,
            @PathVariable String key, @RequestBody(required = false) PlayRequest body) {
        access.requireLeague(leagueId);
        return plays.play(leagueId, seriesId, key, body, user.id());
    }

    @PostMapping("/v1/me/leagues/{leagueId}/card-plays/{playId}/respond")
    public PlayResultDto respond(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @PathVariable Long playId,
            @Valid @RequestBody RespondRequest body) {
        access.requireLeague(leagueId);
        return plays.respond(leagueId, playId, body.key(), user.id());
    }

    @PostMapping("/v1/me/leagues/{leagueId}/cards/recharge")
    public PlayResultDto recharge(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @Valid @RequestBody RechargeRequest body) {
        access.requireLeague(leagueId);
        return plays.recharge(leagueId, body.cardId(), user.id());
    }

    /** Who you could challenge and your rematches, or why not (only yours). */
    @GetMapping("/v1/me/leagues/{leagueId}/challenges")
    public ChallengeOptionsDto challengeOptions(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId) {
        access.requireLeague(leagueId);
        return plays.challengeOptions(leagueId, user.id());
    }

    /** Challenge (phase 5): a one-off best of 3 for a title held by someone else, live at once. */
    @PostMapping("/v1/me/leagues/{leagueId}/challenges")
    public ChallengeResultDto challenge(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId,
            @Valid @RequestBody ChallengeRequest body) {
        access.requireLeague(leagueId);
        return plays.challenge(leagueId, body.titleId(), user.id());
    }

    /** Your one rematch for a title you lost to a Challenge. */
    @PostMapping("/v1/me/leagues/{leagueId}/rematches/{rematchId}")
    public TournamentDto rematch(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @PathVariable Long rematchId) {
        return tournaments.rematch(leagueId, rematchId, user);
    }

    @GetMapping("/v1/leagues/{leagueId}/tournaments/{tournamentId}/card-plays")
    public List<CardPlayDto> feed(@PathVariable Long leagueId, @PathVariable Long tournamentId) {
        access.requireLeague(leagueId);
        return plays.feed(leagueId, tournamentId);
    }
}
