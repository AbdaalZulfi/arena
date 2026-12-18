package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/**
 * Underdog: played while you're behind in a match of more than one game, your hand has a fourth hero, in
 * this game and in every later game of the match that you start behind (TournamentHeroes deals those).
 */
@Component
public class UnderdogPower extends GrowHandPower {

    public UnderdogPower(TournamentHeroes heroes) {
        super(heroes);
    }

    @Override
    public String key() {
        return "underdog";
    }

    @Override
    public String whyNot(GameContext g) {
        return g.bestOf() && g.wins() < g.theirWins() ? null : "Only while you're behind in a match.";
    }

    @Override
    protected int size(int now) {
        return now + 1;
    }

    @Override
    protected String said(GameContext g) {
        return g.me() + " is the Underdog: a fourth hero while behind.";
    }
}
