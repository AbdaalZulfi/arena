package com.abdaalrana.arena.games.mlbb.cards;

import java.util.List;

/**
 * Mobile Legends' twelve battle spells, by the names the game shows. The spell cards (Spell Ban, Edict,
 * Twin Spell) name one of them; the scoreboard after a game shows which spell each player took.
 */
public final class BattleSpells {

    public static final List<String> ALL = List.of("Execute", "Retribution", "Inspire", "Sprint", "Revitalize", "Aegis", "Petrify",
            "Purify", "Flameshot", "Flicker", "Arrival", "Vengeance");

    private BattleSpells() {
    }
}
