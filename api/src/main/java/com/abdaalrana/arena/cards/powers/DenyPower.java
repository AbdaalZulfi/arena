package com.abdaalrana.arena.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;

/** Deny: cancels a card your opponent played on themselves; core puts their hand back as it was. */
@Component
public class DenyPower extends OwnCardAnswer {

    @Override
    public String key() {
        return "deny";
    }

    @Override
    public Answer answer(GameContext g, Incoming incoming) {
        g.effects().to(Kind.CARD_UNDONE, g.opponentId());
        return new Answer(g.me() + " denied " + g.them() + "'s " + incoming.cardName() + ".", null);
    }
}
