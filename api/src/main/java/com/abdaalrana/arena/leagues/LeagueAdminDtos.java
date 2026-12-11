package com.abdaalrana.arena.leagues;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import com.abdaalrana.arena.common.ApiNullable;
import com.abdaalrana.arena.leagues.ReadDtos.SeasonDto;

/** Bodies for the admin list editors, leagues and season close (PLAN.md 6.3). */
public final class LeagueAdminDtos {

    static final String PERSON_NAME = "[\\p{L}\\p{N} .'_-]{1,40}";
    static final String ICONS = "sword|shield|dagger|wand|target|heart";

    private LeagueAdminDtos() {
    }

    /** One row of the players list. personId null = a new or existing person found by name. */
    public record MemberInput(
            @ApiNullable Long personId,
            @NotBlank @Pattern(regexp = PERSON_NAME, message = "letters, digits, spaces and .'_- only") String name,
            int sortOrder,
            boolean active) {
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

    public record CreateLeagueRequest(@NotBlank @Size(max = 40) String gameId, @NotBlank @Size(max = 40) String name) {
    }

    public record CloseSeasonRequest(@NotBlank String confirm, @NotBlank @Size(max = 40) String newName) {
    }

    public record SeasonClosed(Long closedSeasonId, SeasonDto season) {
    }

    public record CreateCharacterRequest(
            @NotBlank @Size(max = 40) String gameId,
            @NotBlank @Size(max = 40) String name,
            @NotBlank @Size(max = 24) String primaryRole) {
    }

    public record UpdateCharacterRequest(
            @ApiNullable @Size(min = 1, max = 40) String name,
            @ApiNullable @Size(min = 1, max = 24) String primaryRole,
            @ApiNullable Boolean active) {
    }

    /** Payload of lists.updated. */
    public record ListsUpdated(@NotNull String list) {
    }
}
