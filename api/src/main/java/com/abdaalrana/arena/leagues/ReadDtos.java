package com.abdaalrana.arena.leagues;

import java.time.Instant;
import java.util.List;

import com.abdaalrana.arena.common.ApiNullable;
import com.abdaalrana.arena.games.GamesController.GameDto;

/** Core read models (PLAN.md 6.2). Game modules add their own on top. */
public final class ReadDtos {

    private ReadDtos() {
    }

    public record LeagueDto(Long id, String name, String gameId) {
    }

    /**
     * endsAt: when the current season closes and the next one starts; null for an ended one, or with no
     * end set. championUserId: who finished first, once it has ended.
     */
    public record SeasonDto(Long id, String name, boolean current, Instant startedAt, @ApiNullable Instant endedAt,
            @ApiNullable Instant endsAt, @ApiNullable Long championUserId) {
    }

    /**
     * A player in a league. userId is the player everywhere (matches, stats). photo: their profile photo's
     * version (GET /v1/photos/{userId}?v=), null when they have none (initials).
     */
    public record MemberDto(Long userId, String name, int sortOrder, boolean active, @ApiNullable Integer photo,
            @ApiNullable FrameDto frame, @ApiNullable WornTagDto tag) {
    }

    /** The tag a player wears after their name (PLAN.md 9.3e); the app has the emblem for each key. */
    public record WornTagDto(String key, String name, String rarity) {
    }

    /**
     * The frame around a player's face: the title they wear (PLAN.md 9.3d). label: the title (or "Season 2
     * champion"); ornament: mane, turtle, thorns, sparks, crystals, aegis, wheel or laurel; colour: steel,
     * amethyst, ruby, emerald, sapphire, or gold (the season champion alone). border: its animated border
     * (owner 2026-12-18), an image the app loads by this id (tools/borders; "royal" for the champion); null
     * for a title without one, which keeps the drawn frame.
     */
    public record FrameDto(String label, String ornament, String colour, @ApiNullable String border) {

        /** From a title's "ornament/colour" or "ornament/colour/border"; null when it has none. */
        public static FrameDto of(String label, String frame) {
            if (frame == null || !frame.contains("/")) return null;
            String[] parts = frame.split("/");
            return new FrameDto(label, parts[0], parts[1], parts.length > 2 ? parts[2] : null);
        }
    }

    public record GameAccountDto(String gameId, @ApiNullable String displayName, @ApiNullable String rank,
            @ApiNullable String avatarUrl, String status) {
    }

    /** A player as anyone may see them: never usernames, sessions or tokens. */
    public record PlayerDto(Long id, String name, boolean hasLogin, List<GameAccountDto> gameAccounts) {
    }

    /** What every league has, whatever its game. season is null only if a league has no current season. */
    public record LeagueCoreDto(LeagueDto league, GameDto game, @ApiNullable SeasonDto season, List<SeasonDto> seasons,
            List<MemberDto> members, long version) {
    }
}
