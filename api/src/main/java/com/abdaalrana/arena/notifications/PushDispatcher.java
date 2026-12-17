package com.abdaalrana.arena.notifications;

import java.util.UUID;

import org.jobrunr.scheduling.JobScheduler;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Sends a queued push only once its write has committed (a rolled-back write sends nothing), as a
 * background job, so a slow or failing OneSignal never holds up the request and the push is retried.
 */
@Component
public class PushDispatcher {

    private final PushSender sender;
    private final PushProperties props;
    private final JobScheduler jobs;

    public PushDispatcher(PushSender sender, PushProperties props, JobScheduler jobs) {
        this.sender = sender;
        this.props = props;
        this.jobs = jobs;
    }

    @TransactionalEventListener(fallbackExecution = true)
    public void onCommit(PushMessage message) {
        UUID key = UUID.randomUUID();
        if (props.async()) jobs.<PushJob>enqueue(j -> j.deliver(message.heading(), message, key));
        else sender.send(message, key);
    }
}
