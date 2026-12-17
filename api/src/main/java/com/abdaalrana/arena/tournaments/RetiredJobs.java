package com.abdaalrana.arena.tournaments;

import org.jobrunr.scheduling.JobScheduler;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Recurring jobs that no longer exist, taken out of JobRunr's store at start so it never tries to run
 * them: the every-minute tournament entries check went with entry deadlines (user decision 2026-12-17:
 * the admin starts a tournament when he wants).
 */
@Component
class RetiredJobs {

    private final JobScheduler jobs;

    RetiredJobs(JobScheduler jobs) {
        this.jobs = jobs;
    }

    @EventListener(ApplicationReadyEvent.class)
    void drop() {
        jobs.deleteRecurringJob("tournament-entries");
    }
}
