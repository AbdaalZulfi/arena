package com.abdaalrana.arena.games;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import com.abdaalrana.arena.leagues.League;
import com.abdaalrana.arena.tags.TagCount;

/**
 * One game's module (PLAN.md 1.1): its own match model, endpoints (under /v1/{gameId}/...), stats
 * and screens. The core calls modules only through this interface and never imports them.
 */
public interface GameModule {

    /** The game id from games/&lt;id&gt;.json, e.g. "mlbb". */
    String gameId();

    /**
     * The step each player takes before a tournament match (MLBB: picking a hero): for these series,
     * who has done it and when (series id, then user id). Empty: this game has no such step.
     */
    default Optional<Map<Long, Map<Long, Instant>>> readyForSeries(Collection<Long> seriesIds) {
        return Optional.empty();
    }

    /** Who finished a season first, asked once as it closes; empty: nobody played, or the game has no such thing. */
    default Optional<Long> seasonChampion(Long seasonId) {
        return Optional.empty();
    }

    /**
     * Called in the same transaction when a tournament of this game is created: announced by the admin or
     * by Arena itself, or a challenge (MLBB: the game's own bans go on it).
     */
    default void onTournamentCreated(Long tournamentId) {
    }

    /**
     * Called in the same transaction when a player moves a step in The Climb: what this game dealt them for
     * their games still to play (seriesIds) was for the step they stood on, so it starts afresh (MLBB: a hand
     * as big as the new step allows). True when that undid something they had already chosen.
     */
    default boolean onStepChanged(Collection<Long> seriesIds, Long userId) {
        return false;
    }

    /**
     * Called in the same transaction after every result of The Joust: whoever won a charged game takes the loser's
     * horse on in their next game, and only there (MLBB: the hero the loser played). Works out who has one now,
     * so a result fixed or deleted takes it back.
     */
    default void onChargesSettled(Long tournamentId) {
    }

    /** The tags this game has of its own (PLAN.md 9.3e), and how far everyone in the league has got with each. */
    default List<TagCount> tags(Long leagueId) {
        return List.of();
    }

    /** Called in the same transaction when the admin creates a league for this game. */
    default void onLeagueCreated(League league) {
    }
}
