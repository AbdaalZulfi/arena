package com.abdaalrana.arena.leagues;

import org.jobrunr.jobs.annotations.Job;
import org.jobrunr.jobs.annotations.Recurring;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Every minute: seasons that are over close and the next one starts (tests call SeasonEnds themselves). */
@Component
@ConditionalOnProperty(name = "arena.seasons.auto-close", havingValue = "true")
public class SeasonEndJob {

    private static final Logger log = LoggerFactory.getLogger(SeasonEndJob.class);

    private final SeasonEnds ends;

    public SeasonEndJob(SeasonEnds ends) {
        this.ends = ends;
    }

    /** No retry: the next minute looks again. */
    @Recurring(id = "season-ends", cron = "* * * * *", zoneId = "UTC")
    @Job(name = "Seasons that are over", retries = 0)
    public void run() {
        for (Long league : ends.due()) if (ends.check(league)) log.info("Season closed in league {}", league);
    }
}
