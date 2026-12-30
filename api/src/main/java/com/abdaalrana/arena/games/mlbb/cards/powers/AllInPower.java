package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;

/**
 * All In: this round counts double for whoever wins it (AllInRule gives the second when the round is saved).
 * Played on the match for both, so it waits for the other player's answer and only Overrule stops it.
 */
@Component
public class AllInPower extends MlbbGamePower {

    public static final String KEY = "allin";

    @Override
    public String key() {
        return KEY;
    }

    @Override
    public Target target() {
        return Target.BOTH;
    }

    @Override
    public String whyNot(GameContext g) {
        return g.bestOf() ? null : "Only in a match of more than one round.";
    }

    @Override
    public String apply(GameContext g) {
        g.effects().to(Kind.COUNTS_TWICE, g.userId());
        return g.me() + " went All In: this round counts double for whoever wins it.";
    }
}
