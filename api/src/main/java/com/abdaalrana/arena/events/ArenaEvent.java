package com.abdaalrana.arena.events;

import tools.jackson.databind.JsonNode;

/**
 * One row of events_log, as sent over SSE (PLAN.md 6.2). leagueId is null for global changes
 * (heroes, pictures) that every league's listeners should hear about. version equals id.
 */
public record ArenaEvent(long id, Long leagueId, String kind, JsonNode payload) {

    public long version() {
        return id;
    }
}
