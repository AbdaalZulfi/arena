package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;
import com.abdaalrana.arena.games.mlbb.MlbbModule;

/**
 * Revive (owner 2026-12-30: a defence, played as your answer like Freeze): cancels a card that takes a hero
 * out of your hand (Steal, Sabotage, Forced Hand), before it acts.
 */
@Component
public class RevivePower implements AnswerPower {

    @Override
    public String key() {
        return "revive";
    }

    @Override
    public String gameId() {
        return MlbbModule.GAME_ID;
    }

    @Override
    public boolean answers(GamePower incoming) {
        return incoming.target() == GamePower.Target.OPPONENT && incoming instanceof BlindPickPower blind && blind.removes();
    }

    @Override
    public Answer answer(GameContext g, Incoming incoming) {
        g.effects().to(Kind.CARD_UNDONE, g.opponentId());
        return new Answer(g.me() + " revived their hand: " + g.them() + "'s " + incoming.cardName() + " takes nothing.", null);
    }
}
