package com.abdaalrana.arena.games.mlbb.tournaments;

import java.util.List;

import jakarta.validation.constraints.NotNull;

import com.abdaalrana.arena.common.ApiNullable;

/** MLBB tournament heroes: bans, hands and the Face-off reveal (PLAN.md milestone 15, slice 2b). */
public final class TournamentHeroDtos {

    private TournamentHeroDtos() {
    }

    public record BansRequest(@NotNull List<Long> heroIds) {
    }

    public record BansDto(Long tournamentId, List<Long> heroIds) {
    }

    public record LockRequest(@NotNull Long heroId) {
    }

    /** The signed-in player's private hand for a series. opponentLocked: the other side has locked a hero. */
    public record HandDto(Long seriesId, List<Long> heroIds, @ApiNullable Long lockedHeroId, boolean opponentLocked) {
    }

    /** Both hands for Face-off; the locked heroes only when both players have locked. */
    public record FaceOffHeroesDto(
            Long seriesId,
            Long player1Id,
            List<Long> hand1,
            Long player2Id,
            List<Long> hand2,
            @ApiNullable Long pick1,
            @ApiNullable Long pick2) {
    }
}
