package com.abdaalrana.arena.tournaments;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Arena announces the next tournament by itself, a day after one ends (PLAN.md 3.9). That is a job set up
 * when the tournament ends, so one that ended before this existed, or whose job was lost while the server
 * was down, would never be followed. At start every league is looked at once, and an overdue tournament is
 * announced (owner 2026-12-18: nobody should have to push one by hand).
 */
@Component
class OverdueTournaments {

    private final JdbcClient jdbc;
    private final TournamentEngine engine;

    OverdueTournaments(JdbcClient jdbc, TournamentEngine engine) {
        this.jdbc = jdbc;
        this.engine = engine;
    }

    @EventListener(ApplicationReadyEvent.class)
    void catchUp() {
        for (Long league : jdbc.sql("select id from leagues order by id").query(Long.class).list()) engine.announceOverdue(league);
    }
}
