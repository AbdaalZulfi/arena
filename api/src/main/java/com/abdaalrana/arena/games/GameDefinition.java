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
        String seedCharacters,
        /** The title pool tournaments are played for (PLAN.md 3.9), seed/<id>/titles.csv; none: no tournaments. */
        @ApiNullable String seedTitles,
        /** The power cards of the game (PLAN.md 3.9), seed/<id>/cards.csv; none: no cards. */
        @ApiNullable String seedCards,
        /**
         * Characters banned in every tournament of this game, by name (owner 2026-12-18; MLBB: the heroes its
         * own 1v1 mode bans, so they can't be played in a match at all). The module puts them on each new one.
         */
        @ApiNullable List<String> tournamentBans,
        @ApiNullable String connector) {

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
