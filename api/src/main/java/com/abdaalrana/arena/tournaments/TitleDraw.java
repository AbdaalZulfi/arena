package com.abdaalrana.arena.tournaments;

import java.util.List;
import java.util.Set;
import java.util.random.RandomGenerator;

import org.springframework.stereotype.Component;

/**
 * Which title a new tournament is played for (PLAN.md 3.9). The admin never chooses: if titles are
 * held by players still in the league, one in three tournaments brings one of them back to be
 * defended; otherwise it's a title never played for here, then any title nobody holds, then any.
 */
@Component
public class TitleDraw {

    private final RandomGenerator random;

    public TitleDraw(RandomGenerator random) {
        this.random = random;
    }

    /**
     * New titles and title fights take turns (user decision 2026-12-17, PLAN.md 3.9).
     *
     * @param pool      every title of the league's game that can be drawn (not retired), in a stable order
     * @param held      titles held now by active members, the one longest without being on the line first
     * @param playedFor titles of the league's tournaments so far (cancelled ones excluded)
     * @param fightTurn the last tournament was for a new title (or there was none): a held title comes back
     * @return the title id, or null when the pool is empty
     */
    public Long draw(List<Long> pool, List<Long> held, Set<Long> playedFor, boolean fightTurn) {
        return choose(pool, held, playedFor, fightTurn, random);
    }

    static Long choose(List<Long> pool, List<Long> held, Set<Long> playedFor, boolean fightTurn, RandomGenerator random) {
        if (pool.isEmpty()) return null;
        if (fightTurn && !held.isEmpty()) return held.get(0);
        List<Long> fresh = pool.stream().filter(id -> !playedFor.contains(id)).toList();
        if (!fresh.isEmpty()) return fresh.get(random.nextInt(fresh.size()));
        List<Long> free = pool.stream().filter(id -> !held.contains(id)).toList();
        if (!free.isEmpty()) return free.get(random.nextInt(free.size()));
        return pool.get(random.nextInt(pool.size()));
    }
}
