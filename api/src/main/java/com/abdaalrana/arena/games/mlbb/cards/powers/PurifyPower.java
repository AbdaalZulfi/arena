package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;
import com.abdaalrana.arena.games.mlbb.MlbbModule;

/**
 * Purify (owner 2026-12-30: a defence, played as your answer like Freeze): cancels a battle spell card or an
 * item card played on you (Spell Ban, Edict, Dead Weight), before it acts. A narrower Freeze, on purpose:
 * every card exists once, so the same kind of defence sits under more than one title.
 */
@Component
public class PurifyPower implements AnswerPower {

    @Override
    public String key() {
        return "purify";
    }

    @Override
    public String gameId() {
        return MlbbModule.GAME_ID;
    }

    @Override
    public boolean answers(GamePower incoming) {
        return incoming.target() == GamePower.Target.OPPONENT && (incoming instanceof SpellPower || incoming instanceof DeadWeightPower);
    }

    @Override
    public Answer answer(GameContext g, Incoming incoming) {
        g.effects().to(Kind.CARD_UNDONE, g.opponentId());
        return new Answer(g.me() + " purified " + g.them() + "'s " + incoming.cardName() + ".", null);
    }
}
