package com.abdaalrana.arena.leagues;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** events_log is written in milestone 4; for now only its version number is read. */
@Repository
public class EventsLogRepository {

    private final JdbcClient jdbc;

    public EventsLogRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** The data version clients compare against (PLAN.md 6.2): the highest events_log id. */
    public long version() {
        return jdbc.sql("select coalesce(max(id), 0) from events_log").query(Long.class).single();
    }
}
