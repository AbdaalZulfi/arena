package com.abdaalrana.arena.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;

/**
 * Mirror: the card just played on you bounces back at whoever played it (a Steal steals from them
 * instead). Not the cards that change the game for both (they aren't mirrorable).
 */
@Component
public class MirrorPower implements AnswerPower {

    @Override
    public String key() {
        return "mirror";
    }

    @Override
    public boolean answers(GamePower incoming) {
        return incoming.target() == GamePower.Target.OPPONENT && incoming.mirrorable();
    }

    @Override
    public Answer answer(GameContext g, Incoming incoming) {
        g.effects().to(Kind.CARD_UNDONE, g.opponentId());
        incoming.power().apply(g);
        return new Answer(g.me() + " bounced " + g.them() + "'s " + incoming.cardName() + " back with Mirror.", incoming.power().key());
    }
}
