package com.abdaalrana.arena.cards;

import java.util.Arrays;
import java.util.Optional;

/**
 * How rare a card is (PLAN.md 3.9): its finish (common plain, rare silver, epic the kind's colour,
 * legendary gold, ghost pale). Only a look since 2026-12-18 (owner: the odds are gone, a title's
 * champion always gets its card). Stored by level.
 */
public enum Rarity {
    COMMON(1), RARE(2), EPIC(3), LEGENDARY(4), GHOST(5);

    private final int level;

    Rarity(int level) {
        this.level = level;
    }

    public int level() {
        return level;
    }

    /** Its name in the seed file and the API: "common", "ghost". */
    public String id() {
        return name().toLowerCase();
    }

    public static Rarity ofLevel(int level) {
        return Arrays.stream(values()).filter(r -> r.level == level).findFirst()
                .orElseThrow(() -> new IllegalStateException("No rarity " + level));
    }

    public static Optional<Rarity> ofId(String id) {
        return Arrays.stream(values()).filter(r -> r.id().equals(id)).findFirst();
    }
}
