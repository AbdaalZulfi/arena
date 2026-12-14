package com.abdaalrana.arena.support;

import java.util.ArrayList;
import java.util.List;

import com.abdaalrana.arena.notifications.PushMessage;
import com.abdaalrana.arena.notifications.PushSender;

/** Tests: keeps every push instead of calling OneSignal. */
public class RecordingPushSender implements PushSender {

    private final List<PushMessage> sent = new ArrayList<>();

    @Override
    public synchronized void send(PushMessage message) {
        sent.add(message);
    }

    public synchronized void clear() {
        sent.clear();
    }

    /** Every push this user got, oldest first. */
    public synchronized List<PushMessage> to(Long userId) {
        return sent.stream().filter(m -> m.userIds().contains(userId)).toList();
    }

    public synchronized List<PushMessage> all() {
        return List.copyOf(sent);
    }
}
