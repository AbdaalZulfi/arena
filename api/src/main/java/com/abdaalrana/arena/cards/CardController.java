package com.abdaalrana.arena.cards;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.cards.CardDtos.CardDto;
import com.abdaalrana.arena.cards.CardDtos.MyCardDto;
import com.abdaalrana.arena.leagues.LeagueAccess;

/** The power cards of a league's game (public, never who holds them) and your own (signed in). */
@RestController
public class CardController {

    private final CardService cards;
    private final LeagueAccess access;

    public CardController(CardService cards, LeagueAccess access) {
        this.cards = cards;
        this.access = access;
    }

    @GetMapping("/v1/leagues/{leagueId}/cards")
    public List<CardDto> list(@PathVariable Long leagueId) {
        access.requireLeague(leagueId);
        return cards.list(leagueId);
    }

    /** Your own cards in a league: signed in, and only yours (nobody knows anyone else's). */
    @GetMapping("/v1/me/cards")
    public List<MyCardDto> mine(@AuthenticationPrincipal AuthUser user, @RequestParam Long leagueId) {
        access.requireLeague(leagueId);
        return cards.mine(leagueId, user.id());
    }
}
