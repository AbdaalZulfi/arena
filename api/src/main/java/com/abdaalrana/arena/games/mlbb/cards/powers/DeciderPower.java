package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/** Decider: in a match's deciding round (whoever wins it wins the match), your hand grows to five heroes. */
@Component
public class DeciderPower extends GrowHandPower {

    public DeciderPower(TournamentHeroes heroes) {
        super(heroes);
    }

    @Override
    public String key() {
        return "decider";
    }

    @Override
    public String whyNot(GameContext g) {
        int needed = g.series().getWinsNeeded();
        return g.bestOf() && g.wins() == needed - 1 && g.theirWins() == needed - 1 ? null : "Only in a match's deciding round.";
    }

    @Override
    protected int size(int now) {
        return Math.max(now, 5);
    }

    @Override
    protected String said(GameContext g) {
        return g.me() + " drew for the Decider: five heroes.";
    }
}
