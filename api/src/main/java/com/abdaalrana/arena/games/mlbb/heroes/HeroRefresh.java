package com.abdaalrana.arena.games.mlbb.heroes;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.HeroSyncResult;

/**
 * One hero refresh (PLAN.md 10): the hero list from Moonton into our database, then the portraits
 * that are new or changed. Monthly on the 1st at 04:00 UTC and on demand from Settings. The app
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

    public HeroRefresh(HeroSync sync, HeroPortraits portraits, EventLog events, TransactionTemplate tx,
            PortraitRepository stored) {
        this.sync = sync;
        this.portraits = portraits;
        this.events = events;
        this.tx = tx;
        this.stored = stored;
    }

    public HeroSyncResult run(Long actorUserId) {
        HeroSyncResult list = sync.sync(actorUserId);
        int stored = portraits.refresh();
        HeroSyncResult result = new HeroSyncResult(list.added(), list.updated(), stored, list.syncedAt());
        if (stored > 0) tx.executeWithoutResult(s -> events.record(null, actorUserId, "characters.updated", result));
        return result;
    }

    /**
     * A server with the sync configured but no portraits yet (a fresh deploy) fills itself once, in the
     * background, so nobody has to press "sync now" first. Afterwards: monthly, or from Settings.
     */
    @EventListener(ApplicationReadyEvent.class)
    public void firstRun() {
        if (!sync.available() || stored.count() > 0) return;
        Thread.ofVirtual().name("hero-sync-first-run").start(() -> {
            try {
                HeroSyncResult r = run(null);
                log.info("First hero sync: {} added, {} updated, {} portraits.", r.added(), r.updated(), r.portraits());
            } catch (RuntimeException e) {
                log.warn("First hero sync failed: {}", e.getMessage());
            }
        });
    }

    @Scheduled(cron = "0 0 4 1 * *", zone = "UTC")
    public void monthly() {
        if (!sync.available()) return;
        try {
            HeroSyncResult r = run(null);
            log.info("Monthly hero sync: {} added, {} updated, {} portraits.", r.added(), r.updated(), r.portraits());
        } catch (RuntimeException e) {
            log.warn("Monthly hero sync failed: {}", e.getMessage());
        }
    }
}
