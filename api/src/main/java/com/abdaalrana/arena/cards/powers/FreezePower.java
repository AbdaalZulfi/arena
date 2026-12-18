package com.abdaalrana.arena.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;

/** Freeze: cancels a card just played on you; its effect is undone (core restores the game before it). */
@Component
public class FreezePower implements AnswerPower {

    @Override
    public String key() {
        return "freeze";
    }

    @Override
    public boolean answers(GamePower incoming) {
        return incoming.target() == GamePower.Target.OPPONENT;
    }

    @Override
    public Answer answer(GameContext g, Incoming incoming) {
        g.effects().to(Kind.CARD_UNDONE, g.opponentId());
        return new Answer(g.me() + " froze " + g.them() + "'s " + incoming.cardName() + ".", null);
    }
}
