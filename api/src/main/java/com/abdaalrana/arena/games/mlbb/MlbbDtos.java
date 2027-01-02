package com.abdaalrana.arena.games.mlbb;

import java.time.Instant;
import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import com.abdaalrana.arena.common.ApiNullable;
import com.abdaalrana.arena.games.mlbb.heroes.CharacterEntity;
import com.abdaalrana.arena.games.mlbb.matches.Match;
import com.abdaalrana.arena.games.mlbb.roles.LeagueRole;
import com.abdaalrana.arena.leagues.ReadDtos.LeagueCoreDto;

/** Read models and bodies of the MLBB module (PLAN.md 6, under /v1/mlbb). */
public final class MlbbDtos {

    static final String ICONS = "swords|shield|slice|wand-sparkles|crosshair|heart-plus|circle-dot";

    private MlbbDtos() {
    }

    /**
     * A hero. hasPortrait: a synced official portrait exists; hasArt: its 500 px painting too (both served
     * to signed-in users only). artAt: when the painting was stored, so the app keeps it until it changes.
     */
    public record HeroDto(Long id, String name, String primaryRole, @ApiNullable String secondaryRole, boolean hasPortrait,
            boolean hasArt, @ApiNullable Instant artAt, boolean active) {

        public static HeroDto of(CharacterEntity c) {
            return new HeroDto(c.getId(), c.getName(), c.getPrimaryRole(), c.getSecondaryRole(), c.getPortraitAt() != null, c.getArtAt() != null,
                    c.getArtAt(), c.isActive());
        }
    }

    /** A wheel role in one league. */
    public record RoleDto(Long id, String name, int sortOrder, boolean active, @ApiNullable String color,
            @ApiNullable String icon) {

        public static RoleDto of(LeagueRole r) {
            return new RoleDto(r.getId(), r.getName(), r.getSortOrder(), r.isActive(), r.getColor(), r.getIcon());
        }
    }

    /**
     * One 1v1 result. role and heroes can be null for imported matches (PLAN.md 3.5). tournamentId: the
     * tournament it was played for, null for a game from the dice.
     */
    public record MatchDto(Long id, int matchNo, @ApiNullable String role, Long player1Id,
            @ApiNullable Long character1Id, Long player2Id, @ApiNullable Long character2Id, Long winnerId, int score1,
            int score2, @ApiNullable String externalRef, String source, Instant createdAt,
            @ApiNullable Long tournamentId) {

        public static MatchDto of(Match m, Long tournamentId) {
            return new MatchDto(m.getId(), m.getMatchNo(), m.getRole(), m.getPlayer1Id(), m.getCharacter1Id(),
                    m.getPlayer2Id(), m.getCharacter2Id(), m.getWinnerId(), m.getScore1(), m.getScore2(),
                    m.getExternalRef(), m.getSource(), m.getCreatedAt(), tournamentId);
        }
    }

    /**
     * A match being played right now: started, not saved or left yet. The server's own record of it, the
     * same for everyone (owner 2026-12-19): kills1 and kills2, the count so far; winnerId, who is marked the
     * winner (not saved yet); version, which goes up with every change, so a screen keeps the newest it
     * has seen. id names it for the calls that change it.
     */
    public record LiveMatchDto(Long id, String role, Long player1Id, Long character1Id, Long player2Id, Long character2Id,
            @ApiNullable Long seriesId, Long startedById, Instant startedAt, int kills1, int kills2, @ApiNullable Long winnerId,
            int version) {
    }

    /**
     * Everything an MLBB league's screens need in one call: the core view plus roles, heroes, matches,
     * the faces members picked (no entry: automatic), and the matches being played now.
     */
    /** artStyle: how the match page shows the heroes, "ink" or "painting" (LeagueSettingsController). */
    /** standingBanIds: the heroes banned in every tournament (the game's own 1v1 bans), never dealt in a hand. */
    public record BootstrapDto(LeagueCoreDto core, List<RoleDto> roles, List<HeroDto> heroes, List<MatchDto> matches,
            List<AvatarDto> avatars, List<LiveMatchDto> live, String artStyle, List<Long> standingBanIds) {
    }

    /** How the match page shows the heroes: "ink" (the painting under a light ink screen) or "painting" (alone). */
    public record ArtStyleRequest(@NotBlank @Pattern(regexp = "ink|painting") String artStyle) {
    }

    /** A player's chosen face: the hero shown as their avatar everywhere. */
    public record AvatarDto(Long userId, @ApiNullable Long heroId) {
    }

    /** Pick a hero as your face; null goes back to automatic (the hero you've won with most). */
    public record AvatarRequest(@ApiNullable Long heroId) {
    }

    /** One row of the roles list. id null = new (or an existing role with that name). */
    public record RoleInput(
            @ApiNullable Long id,
            @NotBlank @Size(max = 24) String name,
            int sortOrder,
            boolean active,
            @ApiNullable @Pattern(regexp = "#[0-9A-Fa-f]{6}", message = "a #RRGGBB colour") String color,
            @ApiNullable @Pattern(regexp = ICONS, message = "one of " + ICONS) String icon) {
    }

    public record CreateHeroRequest(@NotBlank @Size(max = 40) String name, @NotBlank @Size(max = 24) String primaryRole) {
    }

    public record UpdateHeroRequest(
            @ApiNullable @Size(min = 1, max = 40) String name,
            @ApiNullable @Size(min = 1, max = 24) String primaryRole,
            @ApiNullable Boolean active) {
    }

    /** One sync: heroes added and updated from Moonton's list, portraits downloaded (new or changed). */
    /**
     * A hero as ink: size × size bytes row by row, Base64; 0 no ink, 255 full. Its colours (to tint the
     * dots): colorSize × colorSize points row by row, three bytes each (red, green, blue), Base64.
     */
    public record HeroPrintDto(int size, String ink, int colorSize, String color) {
    }

    public record HeroSyncResult(int added, int updated, int portraits, Instant syncedAt) {
    }
}
