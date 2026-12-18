package com.abdaalrana.arena.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;

/** Leech: you get the same as a card your opponent played on themselves; theirs stands. */
@Component
public class LeechPower implements AnswerPower {

    @Override
    public String key() {
        return "leech";
    }

    @Override
    public On on() {
        return On.THEIR_OWN;
    }

    @Override
    public boolean answers(GamePower incoming) {
        return incoming.target() == GamePower.Target.SELF && incoming.answerableAfter();
    }

    @Override
    public boolean undoes() {
        return false;
    }

    @Override
    public String whyNotThis(GameContext g, GamePower incoming) {
        return incoming.whyNot(g);
    }

    @Override
    public Answer answer(GameContext g, Incoming incoming) {
        incoming.power().apply(g);
        return new Answer(g.me() + " leeched " + g.them() + "'s " + incoming.cardName() + ": the same for " + g.me() + ".", incoming.power().key());
    }
}
