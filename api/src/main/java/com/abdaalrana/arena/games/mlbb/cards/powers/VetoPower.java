package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.List;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;
import com.abdaalrana.arena.tournaments.TournamentEngine;

/** Veto: the role is drawn again. */
@Component
public class VetoPower extends RoleChangePower {

    public VetoPower(TournamentEngine engine, TournamentHeroes heroes) {
        super(engine, heroes);
    }

    @Override
    public String key() {
        return "veto";
    }

    @Override
    protected String newRole(GameContext g, List<String> active, Set<String> used) {
        return engine.drawRole(g.leagueId(), used);
    }

    @Override
    protected String said(GameContext g, String before, String after) {
        return g.me() + " vetoed " + before + ": it's " + after + " now. New hands for both.";
    }
}
