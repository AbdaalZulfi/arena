package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;
import com.abdaalrana.arena.tournaments.TournamentEngine;

/** Clutch: a Reroll, only in a final. */
@Component
public class ClutchPower extends RerollPower {

    private final TournamentEngine engine;

    public ClutchPower(TournamentHeroes heroes, TournamentEngine engine) {
        super(heroes);
        this.engine = engine;
    }

    @Override
    public String key() {
        return "clutch";
    }

    @Override
    public String whyNot(GameContext g) {
        return engine.isFinal(g.series()) ? null : "Only in a final.";
    }
}
