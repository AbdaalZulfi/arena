package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.random.RandomGenerator;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;

/** Edict: you choose the battle spell your opponent takes this game. Any of the twelve (owner 2026-12-18). */
@Component
public class EdictPower extends SpellPower {

    public EdictPower(RandomGenerator random) {
        super(random);
    }

    @Override
    public String key() {
        return "edict";
    }

    @Override
    public boolean mirrorable() {
        return true;
    }

    @Override
    public String apply(GameContext g) {
        String spell = spell(g);
        g.effects().rule(Kind.MUST_TAKE, g.opponentId(), spell);
        return g.me() + "'s Edict: " + g.them() + " takes " + spell + " this game.";
    }
}
