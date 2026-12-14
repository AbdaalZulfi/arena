package com.abdaalrana.arena.notifications;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Sends a queued push only once its write has committed (a rolled-back write sends nothing), on a
 * virtual thread so a slow OneSignal never holds up the request.
 */
@Component
public class PushDispatcher {

    private final PushSender sender;
    private final PushProperties props;
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();

    public PushDispatcher(PushSender sender, PushProperties props) {
        this.sender = sender;
        this.props = props;
    }

    @TransactionalEventListener(fallbackExecution = true)
    public void onCommit(PushMessage message) {
        if (props.async()) executor.submit(() -> sender.send(message));
        else sender.send(message);
    }
}
