package com.abdaalrana.arena.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;

/**
 * Mirror: the card just played on you bounces back at whoever played it (a Steal steals from them
 * instead). Not the cards that change the game for both (they aren't mirrorable). A card that asks for a
 * choice you can see (a battle spell) asks whoever mirrored it (owner 2026-12-19: "if somebody is mirroring
 * it, Rauf has to select"); a blind one (a face-down hero) is drawn by chance, blind as it is.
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
        GamePower.Choose asks = incoming.power().choose();
        if (asks != GamePower.Choose.NOTHING && asks != GamePower.Choose.THEIR_HERO) return new Answer(line, incoming.power().key(), true);
        incoming.power().apply(g);
        return new Answer(line, incoming.power().key());
    }
}
