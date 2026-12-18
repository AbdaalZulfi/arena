package com.abdaalrana.arena.cards.power;

import java.util.List;

/**
 * What core needs to know of a game module's tournament game for cards (MLBB: hands, picks, roles).
 */
public interface CardGameState {

    String gameId();

    /**
     * The player has picked their hero for this game. Cards stay open for both until both have (owner
     * 2026-12-18): then the heroes are set and the game is on.
     */
    boolean lockedIn(Long seriesId, Long userId, int game);

    /** Takes the player's pick back for this game: they pick again (they played a card after locking in). */
    void unlock(Long seriesId, Long userId, int game);

    /** How many heroes the player holds for this game that they haven't picked (the backs a blind card chooses from). */
    int unpicked(Long seriesId, Long userId, int game);

    /** The game's hands, picks and role as a line, kept with a card that can be undone after it acted. */
    String snapshot(Long seriesId, int game);

    /**
     * The rules cards put on a game inside the game itself, as they stand now, for both players to see
     * (MLBB: battle spells, an item to buy). How cards stack is the game's own business. kind: must_take,
     * cant_take or must_buy.
     */
    default List<Rule> rules(Long seriesId, int game) {
        return List.of();
    }

    record Rule(Long userId, String kind, String what) {
    }

    /** Puts one player's hand back as the snapshot has it and takes their pick back; the other player's stays. */
    void restoreFor(Long seriesId, Long userId, int game, String snapshot);
}
