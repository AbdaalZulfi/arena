package com.abdaalrana.arena.tournaments;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * The pure parts of the formats (PLAN.md 3.9): pairings, how many times through, and standings with
 * their tie-breaks. No database, so it is unit-tested directly.
 */
public final class Bracket {

    public static final String ROUND_ROBIN = "round_robin";
    public static final String CLIMB = "climb";
    public static final List<String> FORMATS = List.of(ROUND_ROBIN, CLIMB);

    /** How many players reach the ladder at most. */
    static final int LADDER_SIZE = 4;

    private Bracket() {
    }

    /** One decided game in a stage: who played and who won. */
    public record Result(long player1, long player2, long winner) {
    }

    /** Times through for a round-robin tournament: 3 with 3 players, twice with 4, once with 5+. */
    static int roundRobinPasses(int players) {
        return players <= 3 ? 3 : players == 4 ? 2 : 1;
    }

    /** Times through for The Climb's qualifier: twice with 3 players, once with 4+ (none with 2). */
    static int qualifierPasses(int players) {
        return players <= 2 ? 0 : players == 3 ? 2 : 1;
    }

    /** How many seeds climb the ladder: the top three or four (two with two players). */
    static int ladderSize(int players) {
        return Math.min(LADDER_SIZE, players);
    }

    /**
     * Every pair once, in list order. Who is first goes round the list like a circle (as the wheel
     * does), so everyone is player 1 in their share: 3 players → [a,b], [c,a], [b,c].
     */
    static List<long[]> pairs(List<Long> players) {
        int n = players.size();
        List<long[]> out = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            for (int j = i + 1; j < n; j++) {
                out.add(j - i > n / 2.0 ? new long[] {players.get(j), players.get(i)} : new long[] {players.get(i), players.get(j)});
            }
        }
        return out;
    }

    /** A player's place in a table: wins, then head-to-head wins against the others on the same wins. */
    record Standing(long player, int wins, int headToHead, int entryIndex) {
    }

    /**
     * The table for a stage: most wins first; players on the same wins are ordered by their wins
     * against each other, then by who joined first.
     */
    static List<Standing> standings(List<Long> players, List<Result> results) {
        Map<Long, Integer> wins = new HashMap<>();
        for (Long p : players) wins.put(p, 0);
        for (Result r : results) wins.merge(r.winner(), 1, Integer::sum);
        List<Standing> table = new ArrayList<>();
        for (int i = 0; i < players.size(); i++) {
            long p = players.get(i);
            int w = wins.getOrDefault(p, 0);
            int h2h = 0;
            for (Result r : results) {
                if (r.winner() != p) continue;
                long other = r.player1() == p ? r.player2() : r.player1();
                if (wins.getOrDefault(other, -1) == w) h2h++;
            }
            table.add(new Standing(p, w, h2h, i));
        }
        table.sort(Comparator.comparingInt(Standing::wins).reversed()
                .thenComparing(Comparator.comparingInt(Standing::headToHead).reversed())
                .thenComparingInt(Standing::entryIndex));
        return table;
    }

    /** Whether the top two of a table are level on wins and head-to-head (a decider is needed). */
    static boolean topTwoTied(List<Standing> table) {
        if (table.size() < 2) return false;
        Standing a = table.get(0);
        Standing b = table.get(1);
        return a.wins() == b.wins() && a.headToHead() == b.headToHead();
    }
}
