package com.abdaalrana.arena.cards;

import java.util.Arrays;
import java.util.random.RandomGenerator;

/**
 * How fancy a copy of a card looks, and nothing more: it plays the same (PLAN.md 3.9). Two of them, and a
 * pack is even odds which one is inside (owner 2027-01-01: "you have a 50-50 chance ... either you get this
 * or this one"). It belongs to the copy somebody holds, not to the card. Stored by level.
 */
public enum Rarity {
    RARE(2), LEGENDARY(4);

    private final int level;

    Rarity(int level) {
        this.level = level;
    }

    public int level() {
        return level;
    }

    /** Its name in the API: "rare", "legendary". */
    public String id() {
        return name().toLowerCase();
    }

    /** What a new pack holds. */
    public static Rarity roll(RandomGenerator random) {
        return random.nextBoolean() ? LEGENDARY : RARE;
    }

    public static Rarity ofLevel(int level) {
        return Arrays.stream(values()).filter(r -> r.level == level).findFirst()
                .orElseThrow(() -> new IllegalStateException("No rarity " + level));
    }
}
