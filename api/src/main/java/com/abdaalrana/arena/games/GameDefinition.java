package com.abdaalrana.arena.games;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

import com.abdaalrana.arena.common.ApiNullable;

/** A game definition, loaded from games/<id>.json (PLAN.md 1.1). */
public record GameDefinition(
        String id,
        String name,
        String shortName,
        Noun characterNoun,
        List<RoleDefault> defaultRoles,
        Score score,
        @ApiNullable MatchRef matchRef,
        List<AccountField> accountFields,
        /** How the game's own ranked seasons run, so a league's seasons can follow them (PLAN.md 3.6). */
        @ApiNullable SeasonCycle seasonCycle,
        String seedCharacters,
        /** The title pool tournaments are played for (PLAN.md 3.9), seed/<id>/titles.csv; none: no tournaments. */
        @ApiNullable String seedTitles,
        @ApiNullable String connector) {

    /**
     * One known season start, how long the game's seasons usually last, and how many of ours fit in one
     * (MLBB: two, so every other season still changes with the game's). The real dates vary by a week or so.
     */
    public record SeasonCycle(Instant start, int days, int parts) {

        /**
         * When a season that starts now should end: the first change that leaves it at least half its
         * length (one that starts late must not last a few days).
         */
        public Instant endAfter(Instant from) {
            Instant earliest = from.plus(Duration.ofHours(days * 24L / parts / 2));
            int n = 1;
            while (change(n).isBefore(earliest)) n++;
            return change(n);
        }

        private Instant change(int n) {
            return start.plus(Duration.ofDays((long) n / parts * days + Math.round((double) days * (n % parts) / parts)));
        }
    }

    public record Noun(String one, String many) {
    }

    public record RoleDefault(String name, @ApiNullable String color, @ApiNullable String icon) {
    }

    public record Score(String label, int min, int max) {
    }

    public record MatchRef(String label, String pattern) {
    }

    public record AccountField(String key, String label) {
    }
}
