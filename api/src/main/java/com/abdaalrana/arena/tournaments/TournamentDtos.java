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
     * and score2 are each player's total over its matches (MLBB: kills). The Joust's last round (stage joust):
     * chargedBy, who called their Charge on this game (its winner takes a win from the loser too); seenBy, who
     * can't call it here any more, having looked at their heroes first (or called it).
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
            List<SeriesGameDto> games,
            @ApiNullable Long chargedBy,
            List<Long> seenBy) {
    }

    /**
     * One game of a series (user decision 2026-12-17: every game is its own round): its number, its role,
     * and its match once played. The games so far, then the one being played next while the series is on.
     */
    public record SeriesGameDto(int game, @ApiNullable String role, @ApiNullable Long matchId) {
    }

    public record CrownRequest(@NotNull Long championId) {
    }

    /**
     * A player in a tournament. In Lucky Lives, once it has started: lives, what they rolled (null until
     * they throw their dice); livesLeft,
     * what the recorded games leave them (never below zero); outInRound, the round they ran out in. Null in
     * every other format.
     */
    public record EntryDto(Long userId, Instant joinedAt, @ApiNullable Integer lives, @ApiNullable Integer livesLeft, @ApiNullable Integer outInRound) {
        public EntryDto(Long userId, Instant joinedAt) {
            this(userId, joinedAt, null, null, null);
        }
    }

    /**
     * A tournament. format: round_robin, climb, double_elim, lucky_lives, king_of_the_hill, bounty or challenge. status: announced, live, finished or cancelled. defenderUserId: who held the
     * title when it was announced (they defend it); null for a title nobody held.
     */
    /**
     * The next tournament's kind: "fight" (a held title comes back) or "new" (a new title). at: when it
     * starts by itself (a day after the last one ended; Arena announces it an hour before); null while one
     * is open or before the first. A title fight says early which title comes back and who defends it
     * (owner 2027-01-02); titleId, title and defenderUserId are null for a new title, which stays a surprise.
     */
    public record NextTournamentDto(String kind, @ApiNullable Instant at, @ApiNullable Long titleId, @ApiNullable String title,
            @ApiNullable Long defenderUserId) {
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
            @ApiNullable CardRefDto cardOnLine,
            /** A Challenge's other title on the line; null for every other tournament. */
            @ApiNullable StakeDto stake) {
    }

    /** A page of past tournaments, the latest to end first. next: what to send as before for the page after it; null: that's all of them. */
    public record PastTournamentsDto(List<TournamentDto> items, @ApiNullable Long next) {
    }

    /**
     * A Challenge has two titles on the line (owner 2026-12-18): the holder's (the tournament's title)
     * and one of the challenger's, picked by the holder. titleId null: not picked yet, and choices is what
     * the holder picks from; dueAt: when Arena draws one itself.
     */
    public record StakeDto(Long challengerId, @ApiNullable Long titleId, @ApiNullable String title, List<StakeChoiceDto> choices,
            @ApiNullable Instant dueAt) {
    }

    public record StakeChoiceDto(Long titleId, String title) {
    }

    /** The holder picks which of the challenger's titles they play for. */
    public record StakeRequest(@jakarta.validation.constraints.NotNull Long titleId) {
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

    /** You opened (true) or left (false) one of your matches. */
    public record PresenceRequest(boolean here) {
    }

    /** A match being played right now: the players who have it open (here), for everyone to see and watch. */
    public record LiveSeriesDto(Long seriesId, Long tournamentId, List<Long> here) {
    }

    /** Payload of the tournament.* events. */
    public record TournamentChanged(Long tournamentId, String status) {
    }
}
