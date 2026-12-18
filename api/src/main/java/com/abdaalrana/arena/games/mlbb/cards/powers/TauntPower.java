package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.HandRule;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;

/** Taunt: your opponent picks first, and you see their hero before you pick yours. */
@Component
public class TauntPower extends MlbbGamePower implements HandRule {

    @Override
    public String key() {
        return "taunt";
    }

    @Override
    public Target target() {
        return Target.OPPONENT;
    }

    @Override
    public boolean mirrorable() {
        return true;
    }

    @Override
    public String apply(GameContext g) {
        g.effects().to(Kind.PICKS_FIRST, g.opponentId());
        return g.me() + " taunted " + g.them() + ": " + g.them() + " picks first.";
    }

    @Override
    public void reveal(HandView view) {
        view.showOpponentPick();
    }

    @Override
    public String whyWait(HandView view) {
        return view.opponentPick() == null ? "You taunted them: they pick first." : null;
    }
}
