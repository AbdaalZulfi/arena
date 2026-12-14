package com.abdaalrana.arena.support;

import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.random.RandomGenerator;

/** Real randomness, unless a test queued the next doubles or ints (the title draw). */
public class ScriptedRandom implements RandomGenerator {

    private final SecureRandom real = new SecureRandom();
    private final Deque<Double> doubles = new ArrayDeque<>();
    private final Deque<Integer> ints = new ArrayDeque<>();

    public synchronized void nextDoubles(double... values) {
        for (double v : values) doubles.add(v);
    }

    public synchronized void nextInts(int... values) {
        for (int v : values) ints.add(v);
    }

    public synchronized void reset() {
        doubles.clear();
        ints.clear();
    }

    @Override
    public long nextLong() {
        return real.nextLong();
    }

    @Override
    public synchronized double nextDouble() {
        return doubles.isEmpty() ? real.nextDouble() : doubles.poll();
    }

    @Override
    public synchronized int nextInt(int bound) {
        if (ints.isEmpty()) return real.nextInt(bound);
        return Math.floorMod(ints.poll(), bound);
    }
}
