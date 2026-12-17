package com.abdaalrana.arena.leagues;

import java.time.Instant;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import com.abdaalrana.arena.common.ApiNullable;
import com.abdaalrana.arena.leagues.ReadDtos.SeasonDto;
import com.abdaalrana.arena.users.AdminUserDtos;

/** Bodies for the core admin writes: the player list, new leagues, season close (PLAN.md 6.3). */
public final class LeagueAdminDtos {

    private LeagueAdminDtos() {
    }

    /** One row of the players list. userId null = a new player (without a login) or an existing one by name. */
    public record MemberInput(
            @ApiNullable Long userId,
            @NotBlank @Pattern(regexp = AdminUserDtos.NAME_PATTERN, message = "letters, digits, spaces and .'_- only")
            String name,
            int sortOrder,
            boolean active) {
    }

    public record CreateLeagueRequest(@NotBlank @Size(max = 40) String gameId, @NotBlank @Size(max = 40) String name) {
    }

    /** The game's real season end, once it's announced (Arena's date is an estimate until then). */
    public record SeasonEndRequest(@NotNull Instant endsAt) {
    }

    /** Payload of season.closed. */
    public record SeasonClosed(Long closedSeasonId, SeasonDto season) {
    }

    /** Payload of lists.updated. */
    public record ListsUpdated(String list) {
    }
}
