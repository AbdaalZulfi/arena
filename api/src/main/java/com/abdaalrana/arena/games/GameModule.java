package com.abdaalrana.arena.games;

import java.time.Instant;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;

import com.abdaalrana.arena.leagues.League;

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

    /** Called in the same transaction when the admin creates a league for this game. */
    default void onLeagueCreated(League league) {
    }
}
