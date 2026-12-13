package com.abdaalrana.arena.tournaments;

import java.time.Instant;
import java.util.List;

import jakarta.validation.constraints.NotNull;

import com.abdaalrana.arena.common.ApiNullable;

/** Tournaments and titles (PLAN.md 3.9). */
public final class TournamentDtos {

    private TournamentDtos() {
    }

    /** Announce a tournament. The title is drawn by the server, never sent. */
    public record AnnounceRequest(@NotNull Instant joinBy, @ApiNullable Instant startsAt) {
    }

    public record CrownRequest(@NotNull Long championId) {
    }

    public record EntryDto(Long userId, Instant joinedAt) {
    }

    /**
     * A tournament. status: announced, live, finished or cancelled. defenderUserId: who held the
     * title when it was announced (they defend it); null for a title nobody held.
     */
    public record TournamentDto(
            Long id,
            Long leagueId,
            Long seasonId,
            Long titleId,
            String title,
            @ApiNullable Long defenderUserId,
            String status,
            Instant joinBy,
            @ApiNullable Instant startsAt,
            @ApiNullable Long championUserId,
            List<EntryDto> entries,
            Instant createdAt,
            @ApiNullable Instant startedAt,
            @ApiNullable Instant endedAt) {
    }

    /** One hold of a title: current when until is null. */
    public record TitleHoldDto(
            Long titleId,
            String title,
            Long userId,
            Long tournamentId,
            Instant since,
            @ApiNullable Instant until,
            int defences) {
    }

    /** Payload of the tournament.* events. */
    public record TournamentChanged(Long tournamentId, String status) {
    }
}
