package com.abdaalrana.arena.tags;

import java.util.List;

/**
 * A tag to earn (PLAN.md 9.3e): an emblem that stands after a player's name. need: how far the count must
 * get. joke: for losing; you can wear it, but it is never put on you.
 */
public record Tag(String key, String name, String rarity, String how, int need, boolean joke) {

    public static final String MYTHIC = "mythic";
    public static final String LEGENDARY = "legendary";
    public static final String EPIC = "epic";
    public static final String RARE = "rare";
    public static final String COMMON = "common";

    /** Hardest first. */
    static final List<String> RARITIES = List.of(MYTHIC, LEGENDARY, EPIC, RARE, COMMON);

    public Tag(String key, String name, String rarity, String how, int need) {
        this(key, name, rarity, how, need, false);
    }
}
