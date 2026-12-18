package com.abdaalrana.arena.tournaments;

import com.abdaalrana.arena.cards.CardDtos.CardRefDto;
import com.abdaalrana.arena.leagues.ReadDtos.FrameDto;
import java.time.Instant;
import java.util.List;

import jakarta.validation.constraints.NotNull;

import com.abdaalrana.arena.common.ApiNullable;

/** Tournaments and titles (PLAN.md 3.9). */
public final class TournamentDtos {

    private TournamentDtos() {
    }

    /**
     * Announce a tournament. The title is drawn by the server, never sent. format: round_robin or
     * climb; null = surprise (the server draws it).
     */
    /**
     * One series: first to winsNeeded between two players. stage: round_robin, qualifier, climb or
     * decider. Players are null until known (a ladder rung). wins include head starts; score1
     * and score2 are each player's total over its matches (MLBB: kills).
     */
    public record SeriesDto(
            Long id,
            String stage,
            int round,
            int slot,
            @ApiNullable String role,
            @ApiNullable Long player1Id,
            @ApiNullable Long player2Id,
            int winsNeeded,
            int headStart1,
            int headStart2,
            int wins1,
            int wins2,
            int score1,
            int score2,
            @ApiNullable Long winnerId,
            List<Long> matchIds,
            List<SeriesGameDto> games) {
    }

    /**
     * One game of a series (user decision 2026-12-17: every game is its own round): its number, its role,
     * and its match once played. The games so far, then the one being played next while the series is on.
     */
    public record SeriesGameDto(int game, @ApiNullable String role, @ApiNullable Long matchId) {
    }

    public record CrownRequest(@NotNull Long championId) {
    }

    public record EntryDto(Long userId, Instant joinedAt) {
    }

    /**
     * A tournament. format: round_robin or climb. status: announced, live, finished or cancelled. defenderUserId: who held the
     * title when it was announced (they defend it); null for a title nobody held.
     */
    /**
     * The next tournament's kind: "fight" (a held title comes back) or "new" (a new title). at: when it
     * starts by itself (a day after the last one ended; Arena announces it an hour before); null while one
     * is open or before the first.
     */
    public record NextTournamentDto(String kind, @ApiNullable Instant at) {
    }

    public record TournamentDto(
            Long id,
            Long leagueId,
            Long seasonId,
            Long titleId,
            String title,
            @ApiNullable Long defenderUserId,
            String format,
            String status,
            @ApiNullable Instant joinBy,
            @ApiNullable Instant startsAt,
            @ApiNullable Long championUserId,
            List<EntryDto> entries,
            Instant createdAt,
            @ApiNullable Instant startedAt,
            @ApiNullable Instant endedAt,
            List<SeriesDto> series,
            /** The power card on the line (PLAN.md 3.9); null: none this time. */
            @ApiNullable CardRefDto cardOnLine) {
    }

    /** One hold of a title: current when until is null. */
    public record TitleHoldDto(
            Long titleId,
            String title,
            Long userId,
            Long tournamentId,
            Instant since,
            @ApiNullable Instant until,
            int defences,
            @ApiNullable FrameDto frame) {
    }

    /** Your rematch for a title you lost to a Challenge: one, this season, against its holder now. */
    public record RematchDto(Long id, Long titleId, String title, Long holderId) {
    }

    /** Your rematches (only yours), and why none can be called now (null: they can). */
    public record RematchesDto(@ApiNullable String reason, List<RematchDto> rematches) {
    }

    /** Payload of the tournament.* events. */
    public record TournamentChanged(Long tournamentId, String status) {
    }
}
