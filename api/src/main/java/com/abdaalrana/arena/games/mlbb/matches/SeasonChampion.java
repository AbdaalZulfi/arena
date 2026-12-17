package com.abdaalrana.arena.games.mlbb.matches;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Who finished a season first (PLAN.md 3.6): most wins, then win rate, like the standings in the app.
 * Level on both, it's still earned: wins against each other, then kill difference, then kills, then the
 * last win.
 */
public final class SeasonChampion {

    /** One match, in the order they were played. */
    public record Played(long player1, long player2, long winner, int score1, int score2) {
    }

    private static final class Line {
        final long user;
        int wins;
        int played;
        int kills;
        int deaths;
        int lastWin;

        Line(long user) {
            this.user = user;
        }

        /** wins / played compared without rounding. */
        static int byRate(Line a, Line b) {
            return Long.compare((long) a.wins * b.played, (long) b.wins * a.played);
        }
    }

    private SeasonChampion() {
    }

    public static Optional<Long> of(List<Played> matches) {
        Map<Long, Line> lines = new HashMap<>();
        for (int i = 0; i < matches.size(); i++) {
            Played m = matches.get(i);
            add(lines, m.player1(), m, m.score1(), m.score2(), i);
            add(lines, m.player2(), m, m.score2(), m.score1(), i);
        }
        if (lines.isEmpty()) return Optional.empty();
        Comparator<Line> table = Comparator.<Line>comparingInt(l -> l.wins).thenComparing(Line::byRate);
        Line top = lines.values().stream().max(table).orElseThrow();
        List<Line> level = new ArrayList<>(lines.values().stream().filter(l -> table.compare(l, top) == 0).toList());
        Map<Long, Integer> between = new HashMap<>();
        List<Long> ids = level.stream().map(l -> l.user).toList();
        for (Played m : matches) {
            if (ids.contains(m.player1()) && ids.contains(m.player2())) between.merge(m.winner(), 1, Integer::sum);
        }
        return level.stream()
                .max(Comparator.<Line>comparingInt(l -> between.getOrDefault(l.user, 0))
                        .thenComparingInt(l -> l.kills - l.deaths)
                        .thenComparingInt(l -> l.kills)
                        .thenComparingInt(l -> l.lastWin))
                .map(l -> l.user);
    }

    private static void add(Map<Long, Line> lines, long user, Played m, int kills, int deaths, int order) {
        Line l = lines.computeIfAbsent(user, Line::new);
        l.played++;
        l.kills += kills;
        l.deaths += deaths;
        if (m.winner() == user) {
            l.wins++;
            l.lastWin = order;
        }
    }
}
