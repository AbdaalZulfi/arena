package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.random.RandomGenerator;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbCardGameState;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/** Copycat: a copy of one of their heroes into your hand, blind, from the ones they haven't picked; they keep it. */
@Component
public class CopycatPower extends TakeAHeroPower {

    public CopycatPower(TournamentHeroes heroes, MlbbCardGameState state, RandomGenerator random) {
        super(heroes, state, random);
    }

    @Override
    public String key() {
        return "copycat";
    }

    @Override
    protected boolean takes() {
        return false;
    }

    @Override
    protected boolean keeps() {
        return true;
    }

    @Override
    protected String said(GameContext g) {
        return g.me() + " copied one of " + g.them() + "'s heroes.";
    }
}
