package com.abdaalrana.arena.cards.powers;

import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.GamePower;

/**
 * An answer to a card your opponent played on themselves, after it acted (Deny, Switcheroo, Leech): any
 * card core can still undo (one that says it's answerable after).
 */
abstract class OwnCardAnswer implements AnswerPower {

    @Override
    public On on() {
        return On.THEIR_OWN;
    }

    @Override
    public boolean answers(GamePower incoming) {
        return incoming.target() == GamePower.Target.SELF && incoming.answerableAfter();
    }
}
