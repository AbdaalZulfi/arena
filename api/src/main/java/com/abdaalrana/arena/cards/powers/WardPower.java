package com.abdaalrana.arena.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;

/** Ward: the next card your opponent plays on you this game fails (core stops it: {@link #guards()}). */
@Component
public class WardPower implements GamePower {

    @Override
    public String key() {
        return "ward";
    }

    @Override
    public boolean guards() {
        return true;
    }

    @Override
    public String apply(GameContext g) {
        g.effects().to(Kind.GUARD, g.userId());
        return g.me() + " raised a Ward.";
    }
}
