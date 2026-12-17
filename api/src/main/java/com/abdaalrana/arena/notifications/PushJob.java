package com.abdaalrana.arena.notifications;

import java.util.UUID;

import org.jobrunr.jobs.annotations.Job;
import org.springframework.stereotype.Component;

/** One push as a background job: a failure that may pass (PushFailedException) is tried again for a few minutes. */
@Component
public class PushJob {

    private final PushSender sender;

    public PushJob(PushSender sender) {
        this.sender = sender;
    }

    @Job(name = "Push: %0", retries = 5)
    public void deliver(String heading, PushMessage message, UUID key) {
        sender.send(message, key);
    }
}
