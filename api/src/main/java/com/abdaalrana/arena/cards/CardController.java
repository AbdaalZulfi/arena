package com.abdaalrana.arena.cards;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.cards.CardDtos.CardDto;
import com.abdaalrana.arena.cards.CardDtos.MyCardDto;
import com.abdaalrana.arena.cards.CardDtos.PackDto;
import com.abdaalrana.arena.leagues.LeagueAccess;

/** The power cards of a league's game (public, never who holds them) and your own (signed in). */
@RestController
public class CardController {

    private final CardService cards;
    private final CardPacks packs;
    private final LeagueAccess access;

    public CardController(CardService cards, CardPacks packs, LeagueAccess access) {
        this.cards = cards;
        this.packs = packs;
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

    /** Your packs in a league (only yours): unopened first. */
    @GetMapping("/v1/me/leagues/{leagueId}/packs")
    public List<PackDto> packs(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId) {
        access.requireLeague(leagueId);
        return packs.mine(leagueId, user.id());
    }

    /** Scratches your pack open: its card is yours (a pack from before 2026-12-18 may be a dud). */
    @PostMapping("/v1/me/leagues/{leagueId}/packs/{packId}/open")
    public PackDto open(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @PathVariable Long packId) {
        access.requireLeague(leagueId);
        return packs.open(leagueId, packId, user.id());
    }
}
