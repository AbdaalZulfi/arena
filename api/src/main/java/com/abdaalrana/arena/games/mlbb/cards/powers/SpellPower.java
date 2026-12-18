package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.cards.BattleSpells;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;

/**
 * A card about battle spells (owner 2026-12-18): a rule for this game inside Mobile Legends itself, shown
 * to both players. Arena can't see the game, so the rule is kept by the players: take a spell the card
 * forbids and you lose that game (owner 2026-12-18), which the scoreboard proves. Played on the other
 * player, so it waits for their answer; whoever played it names the spell once it's through.
 */
public abstract class SpellPower extends MlbbGamePower {

    @Override
    public Target target() {
        return Target.OPPONENT;
    }

    @Override
    public Choose choose() {
        return Choose.OPTION;
    }

    @Override
    public List<String> options(GameContext g) {
        return BattleSpells.ALL;
    }

    @Override
    public void check(GameContext g) {
        if (g.option() == null || !BattleSpells.ALL.contains(g.option())) {
            throw ApiException.badRequest("VALIDATION", "Choose a battle spell.");
        }
    }

    /**
     * The spell named, or one drawn at random when nobody named one: a Mirror bounces the card back before
     * its spell is chosen, so chance chooses.
     */
    protected String spell(GameContext g) {
        if (g.option() == null) return BattleSpells.ALL.get(ThreadLocalRandom.current().nextInt(BattleSpells.ALL.size()));
        check(g);
        return g.option();
    }
}
