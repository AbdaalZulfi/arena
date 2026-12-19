package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;

/**
 * Dead Weight: your opponent's first buy this game is a Power Crystal (220 gold, mana and nothing else),
 * kept to the end: not sold, not built into anything. A rule inside the game, like the spell cards: shown
 * to both players, and whoever breaks it loses that game.
 */
@Component
public class DeadWeightPower extends MlbbGamePower {

    public static final String ITEM = "Power Crystal";

    @Override
    public String key() {
        return "deadweight";
    }

    @Override
    public Target target() {
        return Target.OPPONENT;
    }

    @Override
    public boolean mirrorable() {
        return true;
    }

    @Override
    public String apply(GameContext g) {
        g.effects().rule(Kind.MUST_BUY, g.opponentId(), ITEM);
        return g.me() + " hung a Dead Weight on " + g.them() + ": a " + ITEM + " first, kept to the end.";
    }
}
