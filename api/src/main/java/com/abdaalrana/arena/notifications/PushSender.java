package com.abdaalrana.arena.notifications;

import java.util.UUID;

/** Delivers a push notification (OneSignal in production; tests record them instead). */
public interface PushSender {

    /**
     * key: the same for every try of one push, so a retry after a lost answer isn't delivered twice.
     * Throws PushFailedException when trying again may help.
     */
    void send(PushMessage message, UUID key);
}
