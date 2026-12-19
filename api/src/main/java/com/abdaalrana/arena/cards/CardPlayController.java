package com.abdaalrana.arena.cards;

import java.util.List;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.cards.CardPlayDtos.BrowsingRequest;
import com.abdaalrana.arena.cards.CardPlayDtos.CardPlayDto;
import com.abdaalrana.arena.cards.CardPlayDtos.ChoicesDto;
import com.abdaalrana.arena.cards.CardPlayDtos.PlayRequest;
import com.abdaalrana.arena.cards.CardPlayDtos.PlayResultDto;
import com.abdaalrana.arena.cards.CardPlayDtos.RespondRequest;
import com.abdaalrana.arena.cards.CardPlayDtos.SeriesCardsDto;
import com.abdaalrana.arena.cards.CardPlayDtos.UseRequest;
import com.abdaalrana.arena.cards.CardPlayDtos.UseResultDto;
import com.abdaalrana.arena.cards.CardPlayDtos.WatchDto;
import com.abdaalrana.arena.leagues.LeagueAccess;

/**
 * Playing power cards (PLAN.md 3.9): your cards in a tournament game (only yours), playing one, answering
 * one played on you, using one outside a game, and the cards played in a tournament (public). Every card
 * goes through the same endpoints; what it does is its power's.
 */
@RestController
public class CardPlayController {

    private final CardPlays plays;
    private final LeagueAccess access;

    public CardPlayController(CardPlays plays, LeagueAccess access) {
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

    /** You opened or closed your cards in a game: your opponent sees you're choosing one. */
    @PutMapping("/v1/me/leagues/{leagueId}/series/{seriesId}/cards/browsing")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void browsing(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @PathVariable Long seriesId,
            @RequestBody BrowsingRequest body) {
        access.requireLeague(leagueId);
        plays.browsing(leagueId, seriesId, body.open(), user.id());
    }

    @PostMapping("/v1/me/leagues/{leagueId}/card-plays/{playId}/respond")
    public PlayResultDto respond(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @PathVariable Long playId,
            @Valid @RequestBody RespondRequest body) {
        access.requireLeague(leagueId);
        return plays.respond(leagueId, playId, body.key(), user.id());
    }

    /** Lets a card waiting on you through without answering it. */
    @PostMapping("/v1/me/leagues/{leagueId}/card-plays/{playId}/let-go")
    public PlayResultDto letGo(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @PathVariable Long playId) {
        access.requireLeague(leagueId);
        return plays.letGo(leagueId, playId, user.id());
    }

    /** What a card of yours that's through asks you to choose (a face-down hero, a role). */
    @PostMapping("/v1/me/leagues/{leagueId}/card-plays/{playId}/choose")
    public PlayResultDto choose(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @PathVariable Long playId,
            @RequestBody PlayRequest body) {
        access.requireLeague(leagueId);
        return plays.choose(leagueId, playId, body, user.id());
    }

    /** A card used outside a game: what it can be used on, or why not now (only yours). */
    @GetMapping("/v1/me/leagues/{leagueId}/cards/{key}/choices")
    public ChoicesDto choices(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @PathVariable String key) {
        access.requireLeague(leagueId);
        return plays.choices(leagueId, key, user.id());
    }

    /** Uses a card outside a game on one of its choices (Recharge a card, Challenge a title). */
    @PostMapping("/v1/me/leagues/{leagueId}/cards/{key}/use")
    public UseResultDto use(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @PathVariable String key,
            @Valid @RequestBody UseRequest body) {
        access.requireLeague(leagueId);
        return plays.use(leagueId, key, body.choiceId(), user.id());
    }

    /** A match as anyone watching it sees it (signed in only): never a hand, never who holds what. */
    @GetMapping("/v1/me/leagues/{leagueId}/series/{seriesId}/watch")
    public WatchDto watch(@PathVariable Long leagueId, @PathVariable Long seriesId) {
        access.requireLeague(leagueId);
        return plays.watch(leagueId, seriesId);
    }

    @GetMapping("/v1/leagues/{leagueId}/tournaments/{tournamentId}/card-plays")
    public List<CardPlayDto> feed(@PathVariable Long leagueId, @PathVariable Long tournamentId) {
        access.requireLeague(leagueId);
        return plays.feed(leagueId, tournamentId);
    }
}
