package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/** Fourth card: one more hero in your hand. */
@Component
public class FourthCardPower extends GrowHandPower {

    public FourthCardPower(TournamentHeroes heroes) {
        super(heroes);
    }

    @Override
    public String key() {
        return "fourth";
    }

    @Override
    protected int size(int now) {
        return now + 1;
    }

    @Override
    protected String said(GameContext g) {
        return g.me() + " drew a fourth hero.";
    }
}
