package com.abdaalrana.arena.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;

/** Deny: cancels a card your opponent played on themselves; core puts their hand back as it was. */
@Component
public class DenyPower implements AnswerPower {

    @Override
    public String key() {
        return "deny";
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
    public Answer answer(GameContext g, Incoming incoming) {
        g.effects().to(Kind.CARD_UNDONE, g.opponentId());
        return new Answer(g.me() + " denied " + g.them() + "'s " + incoming.cardName() + ".", null);
    }
}
