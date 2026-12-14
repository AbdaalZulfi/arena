package com.abdaalrana.arena.games.mlbb.tournaments;

import java.util.List;

import jakarta.validation.constraints.NotNull;

import com.abdaalrana.arena.common.ApiNullable;

/** MLBB tournament heroes: bans and the Face-off reveal (PLAN.md milestone 15, slice 2b). */
public final class TournamentHeroDtos {

    private TournamentHeroDtos() {
    }

    public record BansRequest(@NotNull List<Long> heroIds) {
    }

    public record BansDto(Long tournamentId, List<Long> heroIds) {
    }

    /** Face-off for a tournament match: the hero Arena dealt each player (the reveal). */
    public record FaceOffHeroesDto(Long seriesId, Long player1Id, Long hero1, Long player2Id, Long hero2) {
    }
}
