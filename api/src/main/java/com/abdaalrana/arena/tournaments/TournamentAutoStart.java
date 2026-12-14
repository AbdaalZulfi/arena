package com.abdaalrana.arena.tournaments;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Once a minute: the last call an hour before entries close, then starts (or cancels) tournaments whose
 * entries have closed (PLAN.md 3.9, 3.10). Tests turn it
 * off (arena.tournaments.auto-start=false) and call TournamentService.autoStartDue themselves.
 */
@Component
@ConditionalOnProperty(name = "arena.tournaments.auto-start", havingValue = "true", matchIfMissing = true)
public class TournamentAutoStart {

    private static final Logger log = LoggerFactory.getLogger(TournamentAutoStart.class);

    private final TournamentService tournaments;

    public TournamentAutoStart(TournamentService tournaments) {
        this.tournaments = tournaments;
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 30_000)
    public void run() {
        try {
            tournaments.remindClosing();
            int changed = tournaments.autoStartDue();
            if (changed > 0) log.info("Auto-started or cancelled {} tournament(s) whose entries closed", changed);
        } catch (RuntimeException e) {
            log.warn("Tournament auto-start failed: {}", e.getMessage());
        }
    }
}
