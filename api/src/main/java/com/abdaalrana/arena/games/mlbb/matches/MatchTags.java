package com.abdaalrana.arena.games.mlbb.matches;

import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.abdaalrana.arena.tags.Tag;
import com.abdaalrana.arena.tags.TagCount;
import com.abdaalrana.arena.tags.Tally;

/** MLBB's own tags (PLAN.md 9.3e), from every match of the league, oldest first. The winner is the stored one. */
public final class MatchTags {

    /** A win streak worth ending, and a losing one worth coming back from. */
    private static final int STREAK = 5;
    /** The wheel's roles. A number, so a role added later takes no Master away. */
    private static final int ROLES = 6;

    public record Played(long player1, long player2, long winner, int kills1, int kills2, long hero1, long hero2, String role) {
    }

    private MatchTags() {
    }

    public static List<TagCount> of(List<Played> matches) {
        Tally won = new Tally(), clean = new Tally(), lost = new Tally(), kills = new Tally(), wins = new Tally(), cleanWins = new Tally(),
                close = new Tally(), fewer = new Tally(), heroes = new Tally(), tried = new Tally(), ended = new Tally(), back = new Tally(),
                unlucky = new Tally(), same = new Tally(), faithful = new Tally(), roles = new Tally();
        Map<List<Long>, Integer> against = new HashMap<>(), withHero = new HashMap<>();
        Map<Long, Map<String, Integer>> byRole = new HashMap<>();
        for (Played m : matches) {
            boolean first = m.winner() == m.player1();
            long w = m.winner(), l = first ? m.player2() : m.player1();
            int k = first ? m.kills1() : m.kills2(), d = first ? m.kills2() : m.kills1();
            long hero = first ? m.hero1() : m.hero2();

            if (won.current(l) >= STREAK) ended.add(w, 1);
            if (lost.current(w) >= STREAK) back.add(w, 1);
            won.run(w, true);
            won.run(l, false);
            lost.run(l, true);
            lost.run(w, false);
            clean.run(w, d == 0);
            clean.run(l, false);
            kills.add(w, k);
            kills.add(l, d);
            tried.different(w, hero);
            tried.different(l, first ? m.hero2() : m.hero1());

            wins.add(w, 1);
            heroes.different(w, hero);
            if (d == 0) cleanWins.add(w, 1);
            if (k < d) fewer.add(w, 1);
            if (k - d == 1) {
                close.add(w, 1);
                unlucky.add(l, 1);
            }
            same.atLeast(w, against.merge(List.of(w, l), 1, Integer::sum));
            against.put(List.of(l, w), 0);
            faithful.atLeast(w, withHero.merge(List.of(w, hero), 1, Integer::sum));
            byRole.computeIfAbsent(w, x -> new HashMap<>()).merge(m.role(), 1, Integer::sum);
        }
        byRole.forEach((u, r) -> roles.atLeast(u, r.values().stream().sorted(Comparator.reverseOrder()).skip(ROLES - 1L).findFirst().orElse(0)));

        return List.of(
                new TagCount(new Tag("godlike", "Godlike", Tag.MYTHIC, "Win 15 games in a row without dying", 15), clean.best()),
                new TagCount(new Tag("reaper", "Reaper", Tag.MYTHIC, "Get 1,000 kills", 1000), kills.best()),
                new TagCount(new Tag("unstoppable", "Unstoppable", Tag.LEGENDARY, "Win 20 games in a row", 20), won.best()),
                new TagCount(new Tag("warlord", "Warlord", Tag.LEGENDARY, "Win 250 games", 250), wins.best()),
                new TagCount(new Tag("savage", "Savage", Tag.EPIC, "Win 10 games in a row", 10), won.best()),
                new TagCount(new Tag("flawless", "Flawless", Tag.EPIC, "Win 5 games in a row without dying", 5), clean.best()),
                new TagCount(new Tag("tyrant", "Tyrant", Tag.EPIC, "Beat the same player 10 times in a row", 10), same.best()),
                new TagCount(new Tag("phantom", "Phantom", Tag.EPIC, "Win 50 games without dying", 50), cleanWins.best()),
                new TagCount(new Tag("master", "Master", Tag.EPIC, "Win 10 games in all 6 roles", 10), roles.best()),
                new TagCount(new Tag("hunter", "Hunter", Tag.RARE, "End 3 win streaks of 5 or more", 3), ended.best()),
                new TagCount(new Tag("hoarder", "Hoarder", Tag.RARE, "Win with 30 different heroes", 30), heroes.best()),
                new TagCount(new Tag("explorer", "Explorer", Tag.RARE, "Play 60 different heroes", 60), tried.best()),
                new TagCount(new Tag("specialist", "Specialist", Tag.RARE, "Win 10 games with one hero", 10), faithful.best()),
                new TagCount(new Tag("clutch", "Clutch", Tag.RARE, "Win 10 games by one kill", 10), close.best()),
                new TagCount(new Tag("blazing", "Blazing", Tag.RARE, "Win 5 games in a row", 5), won.best()),
                new TagCount(new Tag("spoiler", "Spoiler", Tag.COMMON, "End a win streak of 5 or more", 1), ended.best()),
                new TagCount(new Tag("comeback", "Comeback", Tag.COMMON, "Win after losing 5 in a row", 1), back.best()),
                new TagCount(new Tag("thief", "Thief", Tag.COMMON, "Win with fewer kills", 1), fewer.best()),
                new TagCount(new Tag("firstblood", "First Blood", Tag.COMMON, "Win a game", 1), wins.best()),
                new TagCount(new Tag("heartbroken", "Heartbroken", Tag.COMMON, "Lose 10 games by one kill", 10, true), unlucky.best()),
                new TagCount(new Tag("cursed", "Cursed", Tag.COMMON, "Lose 10 in a row", 10, true), lost.best()));
    }
}
