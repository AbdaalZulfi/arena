package com.abdaalrana.arena.cards;

import java.time.Instant;
import java.util.List;

import com.abdaalrana.arena.common.ApiNullable;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public final class CardPlayDtos {

    private CardPlayDtos() {
    }

    /**
     * Playing a card. position: which of the opponent's face-down heroes (1-based; Steal, Copycat), else
     * one at random; role: Call the role; heroId: a hero of your own hand (Keep);
     * option: one of the card's own options (a battle spell).
     */
    public record PlayRequest(@ApiNullable Integer position, @ApiNullable String role, @ApiNullable Long heroId, @ApiNullable String option) {
    }

    public record RespondRequest(@NotBlank String key) {
    }

    /**
     * What happened, in one plain line. choiceCardId, while state is "choosing": the card whose choice you
     * make now, which is the card played, or the card your answer bounced back at them (Mirror).
     */
    public record PlayResultDto(Long playId, Long cardId, String state, String summary, @ApiNullable Long choiceCardId) {

        public PlayResultDto(Long playId, Long cardId, String state, String summary) {
            this(playId, cardId, state, summary, null);
        }
    }

    /** One of your cards in this game: ready to play, or why not (null for an answer that only waits for a card to answer). rarity: your copy's. */
    public record CardStateDto(Long cardId, String key, String rarity, boolean ready, @ApiNullable String reason) {
    }

    /**
     * A rule a card put on this game inside the game itself, for both players to see: the user must take
     * (kind must_take) or can't take (cant_take) this (what: a battle spell), or must buy it first and keep it
     * (must_buy; what: an item). Break it and you lose the game.
     */
    public record GameRuleDto(Long userId, String kind, String what) {
    }

    /**
     * A card waiting for your answer: one played on you, one your opponent played on their own hand, or
     * one played on the game for both. answerable: your cards that can answer it. declared: what it
     * declared as it was played (a role, a battle spell), for you to see before you answer; null when it
     * declares nothing. rarity: of the copy they played.
     */
    public record IncomingDto(Long playId, Long cardId, String key, String name, String rarity, Long byUserId, String summary, List<String> answerable,
            @ApiNullable String declared) {
    }

    /**
     * The card your opponent played this game, in the words anyone may read (owner 2026-12-18: you see every
     * card they play, also one on themselves).
     */
    public record OpponentPlayDto(Long playId, Long cardId, String key, String name, String rarity, String state, String summary) {
    }

    /**
     * Your cards in a tournament game (only yours). myPlay: the card you played this game. roles: what Call
     * the role can choose. opponentUnpicked: the face-down heroes Steal and Copycat choose from.
     * opponentChoosing: your opponent has their cards open now, and how many they hold (never which).
     * opponentPlay: the card they played this game, once it's played. rules: what cards made of this game
     * inside the game itself, for either player.
     */
    public record SeriesCardsDto(int game, List<CardStateDto> mine, @ApiNullable PlayResultDto myPlay, @ApiNullable IncomingDto incoming,
            int opponentUnpicked, List<String> roles, @ApiNullable Integer opponentChoosing, @ApiNullable OpponentPlayDto opponentPlay,
            List<GameRuleDto> rules) {
    }

    /**
     * A match as anyone watching it sees it (owner 2026-12-19): game, the one being played; here, the players
     * who have it open; choosing, those with their cards open (never how many or which); rules, what cards
     * made of this game inside the game itself. Never a hand, and never who holds what. The cards played are
     * the feed's.
     */
    public record WatchDto(Long seriesId, int game, List<Long> here, List<Long> choosing, List<GameRuleDto> rules) {
    }

    /** A card played in a tournament, for everyone (the feed). rarity: of the copy that was played. */
    public record CardPlayDto(Long id, String key, String name, String kind, String rarity, Long userId, @ApiNullable Long targetUserId,
            @ApiNullable Long seriesId, @ApiNullable Integer game, String state, @ApiNullable String summary, Instant playedAt) {
    }

    /** You opened (true) or closed (false) your cards in a game. */
    public record BrowsingRequest(boolean open) {
    }

    /** Using a card outside a game: one of its choices. */
    public record UseRequest(@NotNull Long choiceId) {
    }

    /** What it did, for you; tournamentId: where it's played now, to open (a Challenge). */
    public record UseResultDto(String message, @ApiNullable Long tournamentId) {
    }

    /**
     * One thing a card used outside a game can be used on. label: what it is; action: the button that uses
     * it; userId: whose face goes with it; cardKey: the card shown with it.
     */
    public record ChoiceDto(Long id, String label, String action, @ApiNullable Long userId, @ApiNullable String cardKey) {
    }

    /** A card used outside a game (only yours): its question, why you can't use it now (null: you can), its choices. */
    public record ChoicesDto(String prompt, @ApiNullable String reason, List<ChoiceDto> choices) {
    }
}
