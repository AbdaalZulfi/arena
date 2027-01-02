package com.abdaalrana.arena.tags;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** One count per player, as the games go by in order: a total, the longest run, or how many different things. */
public final class Tally {

    private final Map<Long, Integer> now = new HashMap<>();
    private final Map<Long, Integer> best = new HashMap<>();
    private final Map<Long, Set<Object>> seen = new HashMap<>();

    public void add(Long userId, int n) {
        int value = now.merge(userId, n, Integer::sum);
        best.merge(userId, value, Math::max);
    }

    /** The run goes on, or ends here. */
    public void run(Long userId, boolean goesOn) {
        if (goesOn) add(userId, 1);
        else now.put(userId, 0);
    }

    /** Counts a thing the first time only. */
    public void different(Long userId, Object thing) {
        if (seen.computeIfAbsent(userId, k -> new HashSet<>()).add(thing)) add(userId, 1);
    }

    public void atLeast(Long userId, int value) {
        best.merge(userId, value, Math::max);
    }

    /** The run or total right now. */
    public int current(Long userId) {
        return now.getOrDefault(userId, 0);
    }

    public Map<Long, Integer> best() {
        return Map.copyOf(best);
    }
}
