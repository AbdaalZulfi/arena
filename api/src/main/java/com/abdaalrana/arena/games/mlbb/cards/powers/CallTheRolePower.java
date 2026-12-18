package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.List;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;
import com.abdaalrana.arena.tournaments.TournamentEngine;

/** Call the role: you choose this game's role. */
@Component
public class CallTheRolePower extends RoleChangePower {

    public CallTheRolePower(TournamentEngine engine, TournamentHeroes heroes) {
        super(engine, heroes);
    }

    @Override
    public String key() {
        return "call";
    }

    @Override
    public Choose choose() {
        return Choose.ROLE;
    }

    @Override
    public void check(GameContext g) {
        newRole(g, active(g), used(g));
    }

    @Override
    protected String newRole(GameContext g, List<String> active, Set<String> used) {
        if (g.role() == null || !active.contains(g.role()) || used.contains(g.role())) {
            throw ApiException.badRequest("VALIDATION", "Choose a role this match hasn't had.");
        }
        return g.role();
    }

    @Override
    protected String said(GameContext g, String before, String after) {
        return g.me() + " called the role: " + after + ". New hands for both.";
    }
}
