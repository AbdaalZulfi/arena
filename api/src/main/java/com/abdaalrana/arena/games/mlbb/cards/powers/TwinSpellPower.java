package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.random.RandomGenerator;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;

/** Twin Spell: both of you take the battle spell you name this game. It's a rule for both, so Mirror can't bounce it. */
@Component
public class TwinSpellPower extends SpellPower {

    public TwinSpellPower(RandomGenerator random) {
        super(random);
    }

    @Override
    public String key() {
        return "twinspell";
    }

    @Override
    public String apply(GameContext g) {
        String spell = spell(g);
        g.effects().rule(Kind.MUST_TAKE, g.userId(), spell);
        g.effects().rule(Kind.MUST_TAKE, g.opponentId(), spell);
        return g.me() + " called Twin Spell: both take " + spell + " this game.";
    }
}
