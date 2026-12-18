package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.random.RandomGenerator;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;

/** Spell Ban: your opponent can't take the battle spell you name this game. */
@Component
public class SpellBanPower extends SpellPower {

    public SpellBanPower(RandomGenerator random) {
        super(random);
    }

    @Override
    public String key() {
        return "spellban";
    }

    @Override
    public boolean mirrorable() {
        return true;
    }

    @Override
    public String apply(GameContext g) {
        String spell = spell(g);
        g.effects().rule(Kind.CANT_TAKE, g.opponentId(), spell);
        return g.me() + " banned " + spell + " for " + g.them() + " this game.";
    }
}
