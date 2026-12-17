package com.abdaalrana.arena.cards;

import java.time.Instant;
import java.util.List;

import com.abdaalrana.arena.common.ApiNullable;
import com.abdaalrana.arena.leagues.ReadDtos.FrameDto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public final class CardPlayDtos {

    private CardPlayDtos() {
    }

    /**
     * Playing a card. position: which of the opponent's face-down heroes (1-based; Steal, Copycat), else
     * one at random; role: Call the role; heroId: Second wind's hero, else the one played most recently.
     */
    public record PlayRequest(@ApiNullable Integer position, @ApiNullable String role, @ApiNullable Long heroId) {
    }

    public record RespondRequest(@NotBlank String key) {
    }

    public record RechargeRequest(@NotNull Long cardId) {
    }

    /** What happened, in one plain line. */
    public record PlayResultDto(Long playId, String state, String summary) {
    }

    /** One of your cards in this game: ready to play, or why not. */
    public record CardStateDto(Long cardId, String key, boolean ready, @ApiNullable String reason) {
    }

    /** A card just played on you that you can still answer (before you pick). answerable: your cards that can. */
    public record IncomingDto(Long playId, Long cardId, String key, String name, Long byUserId, String summary, List<String> answerable) {
    }

    /**
     * Your cards in a tournament game (only yours). myPlay: the card you played this game. roles: what Call
     * the role can choose. opponentUnpicked: the face-down heroes Steal and Copycat choose from.
     */
    public record SeriesCardsDto(int game, List<CardStateDto> mine, @ApiNullable PlayResultDto myPlay, @ApiNullable IncomingDto incoming,
            int opponentUnpicked, List<String> roles) {
    }

    /** A card played in a tournament, for everyone (the feed). */
    public record CardPlayDto(Long id, String key, String name, String kind, Long userId, @ApiNullable Long targetUserId,
            @ApiNullable Long seriesId, @ApiNullable Integer game, String state, @ApiNullable String summary, Instant playedAt) {
    }

    /** Challenge a title's holder (phase 5). */
    public record ChallengeRequest(@NotNull Long titleId) {
    }

    /** The challenge that started: open it at tournamentId. */
    public record ChallengeResultDto(Long tournamentId, String summary) {
    }

    /** A title you could challenge for, and who holds it. */
    public record ChallengeTargetDto(Long titleId, String title, Long holderId, @ApiNullable FrameDto frame) {
    }

    /** Your rematch for a title you lost to a Challenge: one, this season, against its holder now. */
    public record RematchDto(Long id, Long titleId, String title, Long holderId) {
    }

    /**
     * Only yours. reason: why you can't use Challenge now (null: you can); targets: the titles held by
     * others; rematchReason: why no rematch can be called now (null: it can); rematches: yours.
     */
    public record ChallengeOptionsDto(@ApiNullable String reason, List<ChallengeTargetDto> targets, @ApiNullable String rematchReason,
            List<RematchDto> rematches) {
    }
}
