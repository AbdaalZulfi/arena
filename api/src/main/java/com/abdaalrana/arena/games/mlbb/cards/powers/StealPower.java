package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.random.RandomGenerator;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbCardGameState;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/** Steal: one of their heroes, blind, from the ones they haven't picked, into your hand; they're down to two. */
@Component
public class StealPower extends TakeAHeroPower {

    public StealPower(TournamentHeroes heroes, MlbbCardGameState state, RandomGenerator random) {
        super(heroes, state, random);
    }

    @Override
    public String key() {
        return "steal";
    }

    @Override
    protected boolean takes() {
        return true;
    }

    @Override
    protected boolean keeps() {
        return true;
    }

    @Override
    protected String said(GameContext g) {
        return g.me() + " took a hero from " + g.them() + "'s hand.";
    }
}
