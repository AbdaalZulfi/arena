package com.abdaalrana.arena.games.mlbb.heroes;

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
import com.abdaalrana.arena.games.mlbb.heroes.HeroStatsSource.SourceStats;

/**
 * Brings each hero's ranked win rate and counters into our database (owner 2026-12-27): every Monday at
 * 05:30 UTC, after the heroes and the game's texts, and at start when we have none yet. Off without a
 * source. One read a hero, a second and a half apart, so a run takes a few minutes.
 */
@Service
public class HeroStatsRefresh {

    private static final Logger log = LoggerFactory.getLogger(HeroStatsRefresh.class);

    private final Optional<HeroStatsSource> source;
    private final HeroStats stats;
    private final EventLog events;
    private final TransactionTemplate tx;
    private final JobScheduler jobs;

    public HeroStatsRefresh(Optional<HeroStatsSource> source, HeroStats stats, EventLog events, TransactionTemplate tx, JobScheduler jobs) {
        this.source = source;
        this.stats = stats;
        this.events = events;
        this.tx = tx;
        this.jobs = jobs;
    }

    public boolean available() {
        return source.isPresent();
    }

    /** Fetches and stores; returns how many heroes changed. The fetch happens outside the transaction. */
    public int run(HeroStatsSource from) {
        List<SourceStats> list = from.fetchStats();
        Integer changed = tx.execute(s -> {
            int n = stats.store(list);
            if (n > 0) events.record(null, null, "mlbb.guide.updated", Map.of("changed", n));
            return n;
        });
        return changed == null ? 0 : changed;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void firstRun() {
        if (available() && stats.missing()) jobs.<HeroStatsRefresh>enqueue(r -> r.refresh());
    }

    /** A failure is thrown, so the job is retried and shows as failed. */
    @Recurring(id = "hero-stats-refresh", cron = "30 5 * * 1", zoneId = "UTC")
    @Job(name = "Hero win rates and counters", retries = 3)
    public void refresh() {
        if (source.isEmpty()) return;
        int changed = run(source.get());
        log.info("Hero stats refresh: {} changed.", changed);
    }
}
