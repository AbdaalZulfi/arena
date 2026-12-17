package com.abdaalrana.arena.cards;

import java.util.Arrays;
import java.util.Optional;

/**
 * How rare a card is (PLAN.md 3.9): its finish (common plain, rare silver, epic the kind's colour,
 * legendary gold, ghost pale) and how often it's on the line when nobody holds it (1 in oneIn).
 * Stored by level.
 */
public enum Rarity {
    COMMON(1, 2), RARE(2, 3), EPIC(3, 4), LEGENDARY(4, 6), GHOST(5, 10);

    private final int level;
    private final int oneIn;

    Rarity(int level, int oneIn) {
        this.level = level;
        this.oneIn = oneIn;
    }

    public int level() {
        return level;
    }

    public int oneIn() {
        return oneIn;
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
