package com.abdaalrana.arena.games.mlbb.matches;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import com.abdaalrana.arena.common.ApiNullable;

/** Bodies for match writes (PLAN.md 6.3). */
public final class MatchDtos {

    private MatchDtos() {
    }

    /** A new match in the current season. Both heroes and the round role are required (PLAN.md 3.5). */
    public record CreateMatchRequest(
            @NotBlank @Size(max = 24) String role,
            @NotNull Long player1Id,
            @NotNull Long character1Id,
            @NotNull Long player2Id,
            @NotNull Long character2Id,
            @NotNull Long winnerId,
            @NotNull @Min(0) @Max(999) Integer score1,
            @NotNull @Min(0) @Max(999) Integer score2,
            @ApiNullable @Size(max = 40) String externalRef,
            /** A tournament series this match plays (PLAN.md 3.9); its players and role must match. */
            @ApiNullable Long seriesId) {
    }

    /** A match both players are starting now (Start on Face-off); it isn't saved yet. */
    public record StartMatchRequest(
            @NotBlank @Size(max = 24) String role,
            @NotNull Long player1Id,
            @NotNull Long character1Id,
            @NotNull Long player2Id,
            @NotNull Long character2Id,
            @ApiNullable Long seriesId) {
    }

    /** Admin fix from History. Only the fields given change; a field can't be cleared this way. */
    public record UpdateMatchRequest(
            @ApiNullable @Size(max = 24) String role,
            @ApiNullable Long player1Id,
            @ApiNullable Long character1Id,
            @ApiNullable Long player2Id,
            @ApiNullable Long character2Id,
            @ApiNullable Long winnerId,
            @ApiNullable @Min(0) @Max(999) Integer score1,
            @ApiNullable @Min(0) @Max(999) Integer score2,
            @ApiNullable @Size(max = 40) String externalRef,
            @ApiNullable @Size(max = 500) String note) {
    }

    /** Payload of match.deleted / match.undone events. */
    public record MatchRemoved(Long id, int matchNo, Long seasonId) {
    }
}
