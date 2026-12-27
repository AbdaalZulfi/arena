package com.abdaalrana.arena.games.mlbb.guide;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.jobrunr.jobs.annotations.Job;
import org.jobrunr.jobs.annotations.Recurring;
import org.jobrunr.scheduling.JobScheduler;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.mlbb.guide.GameTextSource.SourceText;

/**
 * Brings the game's words for items, battle spells and talents into our database (owner 2026-12-27): every
 * Monday at 05:00 UTC, an hour after the heroes, and at start when a kind of them is still missing. Off without a source.
 * The app never calls the source; it reads the texts with the guide.
 */
@Service
public class GameTextRefresh {

    private static final Logger log = LoggerFactory.getLogger(GameTextRefresh.class);

    private final Optional<GameTextSource> source;
    private final GameTexts texts;
    private final EventLog events;
    private final TransactionTemplate tx;
    private final JobScheduler jobs;

    public GameTextRefresh(Optional<GameTextSource> source, GameTexts texts, EventLog events, TransactionTemplate tx, JobScheduler jobs) {
        this.source = source;
        this.texts = texts;
        this.events = events;
        this.tx = tx;
        this.jobs = jobs;
    }

    public boolean available() {
        return source.isPresent();
    }

    /** Fetches and stores; returns how many rows changed. The fetch happens outside the transaction. */
    public int run(GameTextSource from) {
        List<SourceText> list = from.fetchAll();
        Integer changed = tx.execute(s -> {
            int n = texts.store(list);
            if (n > 0) events.record(null, null, "mlbb.guide.updated", Map.of("changed", n));
            return n;
        });
        return changed == null ? 0 : changed;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void firstRun() {
        if (available() && texts.incomplete()) jobs.<GameTextRefresh>enqueue(r -> r.refresh());
    }

    /** A failure is thrown, so the job is retried and shows as failed. */
    @Recurring(id = "game-text-refresh", cron = "0 5 * * 1", zoneId = "UTC")
    @Job(name = "Items, battle spells and talents in the game's words", retries = 3)
    public void refresh() {
        if (source.isEmpty()) return;
        int changed = run(source.get());
        log.info("Game text refresh: {} changed.", changed);
    }
}
