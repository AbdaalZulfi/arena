package com.abdaalrana.arena.notifications;

/** Delivers a push notification (OneSignal in production; tests record them instead). */
public interface PushSender {

    void send(PushMessage message);
}
