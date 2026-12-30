package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.List;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes.CardGame;
import com.abdaalrana.arena.tournaments.TournamentEngine;

/**
 * Shutdown: you declare a role, and your opponent's hand is dealt again from it; yours stays as drawn, and so
 * does the round's role. Any role of the league but the round's own.
 */
@Component
public class ShutdownPower extends ShufflePower {

    private final TournamentEngine engine;

    public ShutdownPower(TournamentHeroes heroes, TournamentEngine engine) {
        super(heroes);
        this.engine = engine;
    }

    @Override
    public String key() {
        return "shutdown";
    }

    @Override
    public Choose choose() {
        return Choose.ROLE;
    }

    @Override
    public String whyNot(GameContext g) {
        return engine.activeRoles(g.leagueId()).isEmpty() || g.view().currentRole() == null ? "This league plays without roles." : null;
    }

    @Override
    public void check(GameContext g) {
        List<String> active = engine.activeRoles(g.leagueId());
        if (g.role() == null || !active.contains(g.role()) || g.role().equalsIgnoreCase(g.view().currentRole())) {
            throw ApiException.badRequest("VALIDATION", "Declare a role other than this round's.");
        }
    }

    @Override
    protected String role(GameContext g, CardGame cg) {
        check(g);
        return g.role();
    }

    @Override
    protected String said(GameContext g) {
        return g.me() + " shut " + g.them() + " down: their hand is dealt from " + g.role() + ".";
    }
}
