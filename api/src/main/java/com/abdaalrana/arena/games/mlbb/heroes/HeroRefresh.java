package com.abdaalrana.arena.games.mlbb.heroes;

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
import com.abdaalrana.arena.games.mlbb.MlbbDtos.HeroSyncResult;

/**
 * One hero refresh (PLAN.md 10): the hero list from Moonton into our database, then the portraits
 * that are new or changed. Every Monday at 04:00 UTC, by itself (user decision 2026-12-16). The app
 * never calls Moonton; it reads heroes and portraits from our API.
 */
@Service
public class HeroRefresh {

    private static final Logger log = LoggerFactory.getLogger(HeroRefresh.class);

    private final HeroSync sync;
    private final HeroPortraits portraits;
    private final EventLog events;
    private final TransactionTemplate tx;
    private final PortraitRepository stored;
    private final JobScheduler jobs;

    public HeroRefresh(HeroSync sync, HeroPortraits portraits, EventLog events, TransactionTemplate tx,
            PortraitRepository stored, JobScheduler jobs) {
        this.sync = sync;
        this.portraits = portraits;
        this.events = events;
        this.tx = tx;
        this.stored = stored;
        this.jobs = jobs;
    }

    private HeroSyncResult run() {
        HeroSyncResult list = sync.sync(null);
        int stored = portraits.refresh();
        HeroSyncResult result = new HeroSyncResult(list.added(), list.updated(), stored, list.syncedAt());
        if (stored > 0) tx.executeWithoutResult(s -> events.record(null, null, "characters.updated", result));
        return result;
    }

    /**
     * A server with the sync configured but no portraits yet (a fresh deploy) fills itself once, in the
     * background. Afterwards: weekly.
     */
    @EventListener(ApplicationReadyEvent.class)
    public void firstRun() {
        if (!sync.available() || stored.count() > 0) return;
        jobs.<HeroRefresh>enqueue(h -> h.refresh());
    }

    /** A failure is thrown, so the job is retried and shows as failed. */
    @Recurring(id = "hero-refresh", cron = "0 4 * * 1", zoneId = "UTC")
    @Job(name = "Heroes and portraits from Moonton", retries = 5)
    public void refresh() {
        if (!sync.available()) return;
        HeroSyncResult r = run();
        log.info("Hero refresh: {} added, {} updated, {} portraits.", r.added(), r.updated(), r.portraits());
    }
}
