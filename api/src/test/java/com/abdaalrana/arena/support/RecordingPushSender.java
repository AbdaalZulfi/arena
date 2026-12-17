package com.abdaalrana.arena.support;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.abdaalrana.arena.notifications.PushFailedException;
import com.abdaalrana.arena.notifications.PushMessage;
import com.abdaalrana.arena.notifications.PushSender;

/** Tests: keeps every push instead of calling OneSignal. */
public class RecordingPushSender implements PushSender {

    private final List<PushMessage> sent = new ArrayList<>();
    private final List<UUID> keys = new ArrayList<>();
    private int failures;

    @Override
    public synchronized void send(PushMessage message, UUID key) {
        keys.add(key);
        if (failures > 0) {
            failures--;
            throw new PushFailedException("OneSignal answered HTTP 503");
        }
        sent.add(message);
    }

    public synchronized void clear() {
        sent.clear();
        keys.clear();
        failures = 0;
    }

    /** The next tries fail the way a busy OneSignal does. */
    public synchronized void failNext(int tries) {
        failures = tries;
    }

    /** The key of every try, failed ones too. */
    public synchronized List<UUID> keys() {
        return List.copyOf(keys);
    }

    /** Every push this user got, oldest first. */
    public synchronized List<PushMessage> to(Long userId) {
        return sent.stream().filter(m -> m.userIds().contains(userId)).toList();
    }

    public synchronized List<PushMessage> all() {
        return List.copyOf(sent);
    }
}
