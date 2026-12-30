package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;

/**
 * Sudden Death (Rauf's idea, written in kills by the owner 2026-12-30): this round ends at the first kill,
 * whoever makes it. A rule inside the game itself for both players: the game is played to its end either way,
 * and the round is recorded as the card makes it (1 to 0 for whoever killed first). Played on the round for
 * both, so only Overrule stops it.
 */
@Component
public class SuddenDeathPower extends MlbbGamePower {

    @Override
    public String key() {
        return "suddendeath";
    }

    @Override
    public Target target() {
        return Target.BOTH;
    }

    @Override
    public String apply(GameContext g) {
        g.effects().rule(Kind.FIRST_KILL, g.userId(), "1");
        g.effects().rule(Kind.FIRST_KILL, g.opponentId(), "1");
        return g.me() + " called Sudden Death: this round ends at the first kill.";
    }
}
