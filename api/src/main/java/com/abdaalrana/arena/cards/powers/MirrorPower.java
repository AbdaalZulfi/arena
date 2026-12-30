package com.abdaalrana.arena.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;

/**
 * Mirror: the card just played on you bounces back at whoever played it (a Steal steals from them
 * instead). Not the cards played on the game for both. A card that declared something comes back as it
 * was declared (owner 2026-12-30: you name Arrival for them, they Mirror it, you take Arrival; this
 * replaces 2026-12-19's "whoever mirrors names the spell"); a blind one (a face-down hero) is drawn by
 * chance, blind as it is.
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
        String line = g.me() + " bounced " + g.them() + "'s " + incoming.cardName() + " back with Mirror.";
        // A play left waiting from before cards were declared as they are played has nothing declared: whoever
        // mirrored it names it, as they did then.
        if (incoming.power().declares() && g.role() == null && g.option() == null) return new Answer(line, incoming.power().key(), true);
        incoming.power().apply(g);
        return new Answer(line, incoming.power().key());
    }
}
