package com.abdaalrana.arena.common;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;

import org.springframework.stereotype.Component;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;

/**
 * Sliding-window counters in memory (one API instance, so that's enough; PLAN.md 4.3). Keys expire
 * an hour after their last use, so memory stays bounded.
 */
@Component
public class RateLimiter {

    private final Cache<String, Deque<Instant>> windows = Caffeine.newBuilder()
            .expireAfterAccess(Duration.ofHours(1))
            .maximumSize(100_000)
            .build();
    private final Clock clock;

    public RateLimiter(Clock clock) {
        this.clock = clock;
    }

    /** Records one hit and says whether it is within the limit. */
    public boolean tryAcquire(String key, int limit, Duration window) {
        Deque<Instant> hits = windows.get(key, k -> new ArrayDeque<>());
        synchronized (hits) {
            Instant now = clock.instant();
            trim(hits, now, window);
            if (hits.size() >= limit) return false;
            hits.addLast(now);
            return true;
        }
    }

    /** True when the key already has `limit` hits in the window (doesn't record one). */
    public boolean isExhausted(String key, int limit, Duration window) {
        Deque<Instant> hits = windows.getIfPresent(key);
        if (hits == null) return false;
        synchronized (hits) {
            trim(hits, clock.instant(), window);
            return hits.size() >= limit;
        }
    }

    public void record(String key) {
        Deque<Instant> hits = windows.get(key, k -> new ArrayDeque<>());
        synchronized (hits) {
            hits.addLast(clock.instant());
        }
    }

    public void clear(String key) {
        windows.invalidate(key);
    }

    private static void trim(Deque<Instant> hits, Instant now, Duration window) {
        Instant cutoff = now.minus(window);
        while (!hits.isEmpty() && !hits.peekFirst().isAfter(cutoff)) hits.pollFirst();
    }
}
