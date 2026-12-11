package com.abdaalrana.arena.events;

import java.util.List;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Every write records an event (audit trail) in the same transaction, and the event is pushed to
 * SSE listeners only after that transaction commits (see SseHub).
 */
@Service
public class EventLog {

    private final JdbcClient jdbc;
    private final JsonMapper json;
    private final ApplicationEventPublisher publisher;

    public EventLog(JdbcClient jdbc, JsonMapper json, ApplicationEventPublisher publisher) {
        this.jdbc = jdbc;
        this.json = json;
        this.publisher = publisher;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public ArenaEvent record(Long leagueId, Long actorUserId, String kind, Object payload) {
        JsonNode body = json.valueToTree(payload);
        long id = jdbc.sql("""
                insert into events_log (league_id, actor_user_id, kind, payload)
                values (:league, :actor, :kind, cast(:payload as jsonb))
                returning id""")
                .param("league", leagueId)
                .param("actor", actorUserId)
                .param("kind", kind)
                .param("payload", json.writeValueAsString(body))
                .query(Long.class)
                .single();
        ArenaEvent event = new ArenaEvent(id, leagueId, kind, body);
        publisher.publishEvent(event);
        return event;
    }

    /** Events a reconnecting client missed: this league's and global ones after lastId, oldest first. */
    @Transactional(readOnly = true)
    public List<ArenaEvent> since(Long leagueId, long lastId, int limit) {
        return jdbc.sql("""
                select id, league_id, kind, payload::text as payload from events_log
                where id > :last and (league_id = :league or league_id is null)
                order by id limit :limit""")
                .param("last", lastId)
                .param("league", leagueId)
                .param("limit", limit)
                .query((rs, n) -> new ArenaEvent(rs.getLong("id"), (Long) rs.getObject("league_id", Long.class),
                        rs.getString("kind"), json.readTree(rs.getString("payload"))))
                .list();
    }
}
