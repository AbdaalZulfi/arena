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

    /**
     * A player's game tag from the account fields in games/<id>.json (MLBB: roleId, zoneId), as the one
     * string stored in game_accounts.external_id. Throws a 400 ApiException when a field is missing or
     * malformed. A game without accounts says so.
     */
    default String accountExternalId(java.util.Map<String, String> fields) {
        throw com.abdaalrana.arena.common.ApiException.badRequest("ACCOUNTS_NOT_SUPPORTED", "This game has no player accounts.");
    }

    /** The account fields back from a stored external id (the reverse of accountExternalId). */
    default java.util.Map<String, String> accountFields(String externalId) {
        return java.util.Map.of();
    }
}
