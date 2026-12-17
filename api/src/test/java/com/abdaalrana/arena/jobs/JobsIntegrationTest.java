package com.abdaalrana.arena.jobs;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.util.HashSet;
import java.util.List;

import org.jobrunr.jobs.RecurringJob;
import org.jobrunr.storage.StorageProvider;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.TestPropertySource;

import com.abdaalrana.arena.notifications.PushMessage;
import com.abdaalrana.arena.support.IntegrationTest;

/** JobRunr on a real Postgres: every job is registered, and a push that fails is tried again (PLAN.md 3.11). */
@TestPropertySource(properties = {
        "jobrunr.background-job-server.enabled=true",
        "jobrunr.background-job-server.poll-interval-in-seconds=5",
        "arena.push.async=true",
        "arena.reminders.enabled=true",
        "arena.seasons.auto-close=true",
        "arena.tournaments.auto-start=true"})
@DirtiesContext
class JobsIntegrationTest extends IntegrationTest {

    @Autowired
    private StorageProvider jobs;

    @Autowired
    private ApplicationEventPublisher publisher;

    @Test
    void everyJobIsScheduledAndAFailedPushIsSentAgain() {
        assertThat(jobs.getRecurringJobs()).extracting(RecurringJob::getId)
                .contains("reminders", "tournament-entries", "season-ends", "hero-refresh");

        pushes.failNext(1);
        PushMessage message = new PushMessage(List.of(1L, 2L), "You're up", "Rauf vs Abdaal", "/tournaments/9", false);
        publisher.publishEvent(message);

        await().atMost(Duration.ofSeconds(60)).until(() -> !pushes.all().isEmpty());
        assertThat(pushes.all()).containsExactly(message);
        assertThat(pushes.keys()).hasSize(2);
        assertThat(new HashSet<>(pushes.keys())).as("the same key, so it can't arrive twice").hasSize(1);
        // The every-minute checks run too.
        await().atMost(Duration.ofSeconds(90)).until(() -> jobs.getJobStats().getSucceeded() >= 3);
        assertThat(jobs.getJobStats().getFailed()).isZero();
    }
}
