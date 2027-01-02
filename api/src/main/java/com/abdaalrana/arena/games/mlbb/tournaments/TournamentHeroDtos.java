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

    /**
     * One player's private hand for the game being played in a series (user decision 2026-12-17: every
     * game is its own round, with its own role and hand), their pick, and whether the other side has
     * picked (never what). game: which game; role: its role.
     */
    /**
     * Power cards: opponentHeroIds, their hand once you've played Peek (never which they picked);
     * opponentPickId, their hero once you've played Taunt and they've picked; waitForOpponent, Taunt played
     * and they haven't picked yet. taken: heroes a card took out of this hand this game (owner 2026-12-18:
     * they stay in sight, marked, so the hand doesn't just shrink), with the card that did it.
     * copiedHeroIds: heroes of this hand a card copied into the other player's this game, marked too.
     * horseHeroId: The Joust, the hero of this hand taken from the one they beat in a charged game, for this game only.
     */
    public record HandDto(Long seriesId, Long playerId, List<Long> heroIds, @ApiNullable Long pickedHeroId, boolean opponentPicked,
            int game, @ApiNullable String role, List<Long> opponentHeroIds, @ApiNullable Long opponentPickId, boolean waitForOpponent, List<TakenHeroDto> taken,
            List<Long> copiedHeroIds, @ApiNullable Long horseHeroId) {
    }

    /** A hero a card took out of your hand, and the card's key (steal, sabotage). */
    public record TakenHeroDto(Long heroId, String by) {
    }

    /** Whether each side of a series has picked for the game being played: booleans only, shown to everyone. */
    public record SeriesPicksDto(Long seriesId, boolean player1Picked, boolean player2Picked) {
    }

    /**
     * Face-off for a tournament match: who has picked, and both heroes only once both have. Never a hand.
     * game: the game of the match these are for (1 + the games played), so a screen holding an earlier
     * game's heroes knows they are not this one's.
     */
    public record FaceOffHeroesDto(
            Long seriesId,
            int game,
            Long player1Id,
            boolean picked1,
            Long player2Id,
            boolean picked2,
            @ApiNullable Long hero1,
            @ApiNullable Long hero2) {
    }
}
