package com.abdaalrana.arena.cards;

/**
 * What a power card does to a game (PLAN.md 3.9), for one game module (MLBB: hands, picks, roles). Core
 * decides who may play what and when (CardPlays); the module changes the game and says what happened.
 */
public interface CardEffects {

    String gameId();

    /** The player has picked their hero for this game: no more cards for them. */
    boolean lockedIn(Long seriesId, Long userId, int game);

    /** How many heroes the player holds for this game that they haven't picked (Steal, Copycat, Sabotage take from these). */
    int unpicked(Long seriesId, Long userId, int game);

    /** The game's hands, picks and role, to undo a card later (Freeze, Mirror). */
    String snapshot(Long seriesId, int game);

    void restore(Long seriesId, int game, String snapshot);

    /**
     * Does the card's effect. Returns one plain line about it for both players and the feed ("Abdaal
     * took a hero from Rauf's hand."): never which hero a blind card took.
     */
    String apply(String effect, PlayContext ctx);

    /** One play: who played it on whom, in which series and game, and the choices it needed. */
    record PlayContext(Long leagueId, Long tournamentId, Long seriesId, int game, Long userId, Long opponentId,
            Integer position, String role, Long heroId) {
    }
}
