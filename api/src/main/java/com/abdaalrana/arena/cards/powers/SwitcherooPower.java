package com.abdaalrana.arena.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;

/**
 * Switcheroo: a card your opponent played on themselves lands on you instead. Core puts their hand back as
 * it was; then the card does for you what it does.
 */
@Component
public class SwitcherooPower extends OwnCardAnswer {

    @Override
    public String key() {
        return "switcheroo";
    }

    @Override
    public String whyNotThis(GameContext g, GamePower incoming) {
        return incoming.whyNot(g);
    }

    @Override
    public Answer answer(GameContext g, Incoming incoming) {
        g.effects().to(Kind.CARD_UNDONE, g.opponentId());
        incoming.power().apply(g);
        return new Answer(g.me() + " turned " + g.them() + "'s " + incoming.cardName() + " around with Switcheroo.", incoming.power().key());
    }
}
