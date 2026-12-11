package com.abdaalrana.arena.games;

import com.abdaalrana.arena.leagues.League;

/**
 * One game's module (PLAN.md 1.1): its own match model, endpoints (under /v1/{gameId}/...), stats
 * and screens. The core calls modules only through this interface and never imports them.
 */
public interface GameModule {

    /** The game id from games/&lt;id&gt;.json, e.g. "mlbb". */
    String gameId();

    /** Called in the same transaction when the admin creates a league for this game. */
    default void onLeagueCreated(League league) {
    }
}
