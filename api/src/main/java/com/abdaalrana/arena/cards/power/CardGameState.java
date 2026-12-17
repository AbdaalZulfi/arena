package com.abdaalrana.arena.cards.power;

/**
 * What core needs to know of a game module's tournament game for cards (MLBB: hands, picks, roles).
 */
public interface CardGameState {

    String gameId();

    /** The player has picked their hero for this game: no more cards for them. */
    boolean lockedIn(Long seriesId, Long userId, int game);

    /** How many heroes the player holds for this game that they haven't picked (the backs a blind card chooses from). */
    int unpicked(Long seriesId, Long userId, int game);

    /** The game's hands, picks and role, to undo a card (Freeze, Mirror). */
    String snapshot(Long seriesId, int game);

    void restore(Long seriesId, int game, String snapshot);
}
