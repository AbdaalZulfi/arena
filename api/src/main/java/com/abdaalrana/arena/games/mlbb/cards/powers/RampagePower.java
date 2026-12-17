package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/** Rampage: your hand grows to five heroes. */
@Component
public class RampagePower extends GrowHandPower {

    public RampagePower(TournamentHeroes heroes) {
        super(heroes);
    }

    @Override
    public String key() {
        return "rampage";
    }

    @Override
    protected int size(int now) {
        return Math.max(5, now);
    }

    @Override
    protected String said(GameContext g) {
        return g.me() + "'s hand grew to five heroes.";
    }
}
