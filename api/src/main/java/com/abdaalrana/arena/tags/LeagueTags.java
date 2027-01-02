package com.abdaalrana.arena.tags;

import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/** The tags any game's league has: tournaments, titles and seasons. Worked out from what happened, oldest first. */
final class LeagueTags {

    static final String CHALLENGE = "challenge";

    /** A finished tournament, and who won it (null: nobody). */
    record Won(String format, Long championId) {
    }

    /** Who held a title, from when until when (null: still). defences: how often they won it again. */
    record Held(Long titleId, Long userId, Instant since, Instant until, int defences) {
    }

    private LeagueTags() {
    }

    static List<TagCount> of(List<Won> tournaments, List<Held> holds, List<Long> seasonChampions) {
        Tally row = new Tally(), types = new Tally(), wins = new Tally(), duels = new Tally();
        Set<Long> champions = new HashSet<>();
        for (Won t : tournaments) if (t.championId() != null) champions.add(t.championId());
        for (Won t : tournaments) {
            // A Challenge is two players' own business: it neither makes nor breaks a run of tournaments.
            if (CHALLENGE.equals(t.format())) {
                if (t.championId() != null) duels.add(t.championId(), 1);
                continue;
            }
            for (Long u : champions) row.run(u, u.equals(t.championId()));
            if (t.championId() == null) continue;
            wins.add(t.championId(), 1);
            types.different(t.championId(), t.format());
        }

        Tally seasons = new Tally();
        for (Long u : new HashSet<>(seasonChampions.stream().filter(Objects::nonNull).toList())) {
            for (Long c : seasonChampions) seasons.run(u, u.equals(c));
        }

        Tally atOnce = new Tally(), taken = new Tally(), kept = new Tally();
        Map<Long, Long> last = new HashMap<>();
        for (Held h : holds) {
            atOnce.atLeast(h.userId(), (int) holds.stream().filter(x -> x.userId().equals(h.userId()) && !x.since().isAfter(h.since())
                    && (x.until() == null || x.until().isAfter(h.since()))).count());
            Long before = last.put(h.titleId(), h.userId());
            if (before != null && !before.equals(h.userId())) taken.add(h.userId(), 1);
            kept.atLeast(h.userId(), h.defences());
        }

        return List.of(
                new TagCount(new Tag("immortal", "Immortal", Tag.MYTHIC, "Win 20 tournaments in a row", 20), row.best()),
                new TagCount(new Tag("emperor", "Emperor", Tag.MYTHIC, "Win 3 seasons in a row", 3), seasons.best()),
                new TagCount(new Tag("dynasty", "Dynasty", Tag.LEGENDARY, "Win 6 tournaments in a row", 6), row.best()),
                new TagCount(new Tag("conqueror", "Conqueror", Tag.LEGENDARY, "Win 6 different types of tournament", 6), types.best()),
                new TagCount(new Tag("collector", "Collector", Tag.LEGENDARY, "Hold 7 titles at once", 7), atOnce.best()),
                new TagCount(new Tag("kingslayer", "Kingslayer", Tag.EPIC, "Take 5 titles from other players", 5), taken.best()),
                new TagCount(new Tag("guardian", "Guardian", Tag.EPIC, "Defend the same title 3 times", 3), kept.best()),
                new TagCount(new Tag("duelist", "Duelist", Tag.RARE, "Win 3 Challenges", 3), duels.best()),
                new TagCount(new Tag("victor", "Victor", Tag.COMMON, "Win a tournament", 1), wins.best()));
    }
}
