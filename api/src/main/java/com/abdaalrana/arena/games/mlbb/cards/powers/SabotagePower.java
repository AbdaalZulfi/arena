package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.random.RandomGenerator;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbCardGameState;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/** Sabotage: one of their heroes removed from their hand, blind (you choose it face down), from the ones they haven't picked. */
@Component
public class SabotagePower extends TakeAHeroPower {

    public SabotagePower(TournamentHeroes heroes, MlbbCardGameState state, RandomGenerator random) {
        super(heroes, state, random);
    }

    @Override
    public String key() {
        return "sabotage";
    }

    @Override
    protected boolean takes() {
        return true;
    }

    @Override
    protected boolean keeps() {
        return false;
    }

    @Override
    protected String said(GameContext g) {
        return g.me() + " removed a hero from " + g.them() + "'s hand.";
    }
}
