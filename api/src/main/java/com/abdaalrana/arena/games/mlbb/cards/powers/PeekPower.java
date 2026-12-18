package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.HandRule;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;

/** Peek: you see your opponent's hand for this game, never which of it they picked. */
@Component
public class PeekPower extends MlbbGamePower implements HandRule {

    @Override
    public String key() {
        return "peek";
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
        g.effects().to(Kind.HAND_SEEN, g.opponentId());
        return g.me() + " looked at " + g.them() + "'s hand.";
    }

    @Override
    public void reveal(HandView view) {
        view.showOpponentHand();
    }
}
