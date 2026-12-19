package com.abdaalrana.arena.cards.powers;

import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.GamePower;

/**
 * An answer to a card your opponent plays on themselves, while it waits for you (Deny, Switcheroo, Leech):
 * any such card that says it can be answered.
 */
abstract class OwnCardAnswer implements AnswerPower {

    @Override
    public On on() {
        return On.THEIR_OWN;
    }

    @Override
    public boolean answers(GamePower incoming) {
        return incoming.target() == GamePower.Target.SELF && incoming.answerable();
    }
}
