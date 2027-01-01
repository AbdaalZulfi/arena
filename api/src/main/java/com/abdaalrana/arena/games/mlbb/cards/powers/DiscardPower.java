package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;

/**
 * First Blood (called Discard until 2027-01-01, as its key still is; Rauf's idea, written in kills by the owner 2026-12-30): you start this round with one kill. A
 * rule inside the game itself, like the spell cards: Arena can't see the game, so it's shown to both players
 * and the round is recorded as the card makes it (the game is played to its end either way). Played on your
 * opponent, who starts a kill down: a Ward, Freeze or Mirror answers it.
 */
@Component
public class DiscardPower extends MlbbGamePower {

    @Override
    public String key() {
        return "discard";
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
        g.effects().rule(Kind.KILL_UP, g.userId(), "1");
        return g.me() + " played First Blood: " + g.me() + " starts this round with one kill.";
    }
}
