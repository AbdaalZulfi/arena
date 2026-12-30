package com.abdaalrana.arena.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;

/**
 * Overrule (owner 2026-12-30): cancels a card played on the game or the match for both of you (a role
 * change, Twin Spell, Last Stand, Redo, Shield), before it acts. The only card that stops one.
 */
@Component
public class OverrulePower implements AnswerPower {

    @Override
    public String key() {
        return "overrule";
    }

    @Override
    public boolean answers(GamePower incoming) {
        return incoming.target() == GamePower.Target.BOTH;
    }

    @Override
    public Answer answer(GameContext g, Incoming incoming) {
        g.effects().to(Kind.CARD_UNDONE, g.opponentId());
        return new Answer(g.me() + " overruled " + g.them() + "'s " + incoming.cardName() + ".", null);
    }
}
