package com.abdaalrana.arena.games.mlbb.tournaments;

import java.util.List;

import jakarta.validation.constraints.NotNull;

import com.abdaalrana.arena.common.ApiNullable;

/** MLBB tournament heroes: bans, private hands, blind picks and the Face-off reveal (PLAN.md milestone 15). */
public final class TournamentHeroDtos {

    private TournamentHeroDtos() {
    }

    public record BansRequest(@NotNull List<Long> heroIds) {
    }

    public record BansDto(Long tournamentId, List<Long> heroIds) {
    }

    /**
     * playerId: whose pick it is; only the admin sets it, for a player without a login. Empty: the caller's own.
     * heroId empty: Arena picks one of that player's hand at random (the admin, for a player without a login).
     */
    public record LockRequest(@ApiNullable Long heroId, @ApiNullable Long playerId) {
    }

    /** One player's private hand for a series, their pick, and whether the other side has picked (never what). */
    public record HandDto(Long seriesId, Long playerId, List<Long> heroIds, @ApiNullable Long pickedHeroId, boolean opponentPicked) {
    }

    /** Whether each side of a series has picked: booleans only, shown to everyone. */
    public record SeriesPicksDto(Long seriesId, boolean player1Picked, boolean player2Picked) {
    }

    /** Face-off for a tournament match: who has picked, and both heroes only once both have. Never a hand. */
    public record FaceOffHeroesDto(
            Long seriesId,
            Long player1Id,
            boolean picked1,
            Long player2Id,
            boolean picked2,
            @ApiNullable Long hero1,
            @ApiNullable Long hero2) {
    }
}
