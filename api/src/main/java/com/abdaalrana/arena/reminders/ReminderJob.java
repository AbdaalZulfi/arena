package com.abdaalrana.arena.reminders;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Looks for due reminders every minute. Each is sent once, so a restart neither repeats nor skips one. */
@Component
@ConditionalOnProperty(name = "arena.reminders.enabled", havingValue = "true")
public class ReminderJob {

    private static final Logger log = LoggerFactory.getLogger(ReminderJob.class);

    private final ReminderService reminders;

    public ReminderJob(ReminderService reminders) {
        this.reminders = reminders;
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 45_000)
    public void run() {
        int sent = reminders.sendDue();
        if (sent > 0) log.info("Sent {} reminder(s)", sent);
    }
}
