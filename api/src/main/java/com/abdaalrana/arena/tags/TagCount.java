package com.abdaalrana.arena.tags;

import java.util.Map;

/** A tag and how far each player has ever got with it, by user id; nobody missing matters: no entry is none. */
public record TagCount(Tag tag, Map<Long, Integer> best) {

    public int of(Long userId) {
        return best.getOrDefault(userId, 0);
    }

    public boolean earned(Long userId) {
        return of(userId) >= tag.need();
    }
}
