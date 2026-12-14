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

    static final double COMEBACK_CHANCE = 1.0 / 3;

    private final RandomGenerator random;

    public TitleDraw(RandomGenerator random) {
        this.random = random;
    }

    /**
     * @param pool      every title of the league's game, in a stable order
     * @param held      titles held now by active members of the league
     * @param playedFor titles of the league's tournaments so far (cancelled ones excluded)
     * @return the title id, or null when the pool is empty
     */
    public Long draw(List<Long> pool, List<Long> held, Set<Long> playedFor) {
        return choose(pool, held, playedFor, random);
    }

    static Long choose(List<Long> pool, List<Long> held, Set<Long> playedFor, RandomGenerator random) {
        if (pool.isEmpty()) return null;
        if (!held.isEmpty() && random.nextDouble() < COMEBACK_CHANCE) {
            return held.get(random.nextInt(held.size()));
        }
        List<Long> fresh = pool.stream().filter(id -> !playedFor.contains(id)).toList();
        if (!fresh.isEmpty()) return fresh.get(random.nextInt(fresh.size()));
        List<Long> free = pool.stream().filter(id -> !held.contains(id)).toList();
        if (!free.isEmpty()) return free.get(random.nextInt(free.size()));
        return pool.get(random.nextInt(pool.size()));
    }
}
