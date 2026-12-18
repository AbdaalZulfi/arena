package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;

/**
 * Last Stand: one loss from losing the match, you stake this game: win it and it counts as two wins
 * (LastStandRule gives the second when the game is saved). Lose it and the match is lost as it would be.
 */
@Component
public class LastStandPower extends MlbbGamePower {

    public static final String KEY = "laststand";

    @Override
    public String key() {
        return KEY;
    }

    @Override
    public String whyNot(GameContext g) {
        boolean first = g.userId().equals(g.series().getPlayer1Id());
        int theirs = first ? g.view().wins2() : g.view().wins1();
        return g.bestOf() && theirs == g.series().getWinsNeeded() - 1 ? null : "Only when one more loss loses you the match.";
    }

    @Override
    public String apply(GameContext g) {
        g.effects().to(Kind.COUNTS_TWICE, g.userId());
        return g.me() + " made a Last Stand: win this game and it counts as two.";
    }
}
