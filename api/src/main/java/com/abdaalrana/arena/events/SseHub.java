package com.abdaalrana.arena.events;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArraySet;

import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Live updates per league over Server-Sent Events (PLAN.md 12). Listeners get every event of their
 * league plus global ones, after the writing transaction commits. A reconnecting client sends
 * Last-Event-ID and gets what it missed first. A comment every 25 s keeps proxies from timing out.
 */
@Component
public class SseHub {

    static final int REPLAY_LIMIT = 500;

    private final Map<Long, Set<SseEmitter>> listeners = new ConcurrentHashMap<>();
    private final EventLog log;

    public SseHub(EventLog log) {
        this.log = log;
    }

    public SseEmitter subscribe(Long leagueId, Long lastEventId) {
        SseEmitter emitter = new SseEmitter(0L); // no server timeout; heartbeats keep it alive
        Set<SseEmitter> set = listeners.computeIfAbsent(leagueId, k -> new CopyOnWriteArraySet<>());
        Runnable remove = () -> set.remove(emitter);
        emitter.onCompletion(remove);
        emitter.onTimeout(remove);
        emitter.onError(e -> remove.run());
        // Register first, then replay: an event committed in between may arrive twice, never zero
        // times. Clients dedupe by id.
        set.add(emitter);
        try {
            emitter.send(SseEmitter.event().comment("connected"));
            if (lastEventId != null) {
                List<ArenaEvent> missed = log.since(leagueId, lastEventId, REPLAY_LIMIT);
                for (ArenaEvent event : missed) send(emitter, event);
            }
        } catch (IOException e) {
            set.remove(emitter);
            emitter.completeWithError(e);
        }
        return emitter;
    }

    @TransactionalEventListener(fallbackExecution = true)
    public void onEvent(ArenaEvent event) {
        if (event.leagueId() == null) {
            listeners.values().forEach(set -> broadcast(set, event));
        } else {
            Set<SseEmitter> set = listeners.get(event.leagueId());
            if (set != null) broadcast(set, event);
        }
    }

    @Scheduled(fixedRate = 25_000, initialDelay = 25_000)
    public void heartbeat() {
        listeners.values().forEach(set -> set.forEach(emitter -> {
            try {
                emitter.send(SseEmitter.event().comment("hb"));
            } catch (IOException | IllegalStateException e) {
                set.remove(emitter);
            }
        }));
    }

    int listenerCount(Long leagueId) {
        Set<SseEmitter> set = listeners.get(leagueId);
        return set == null ? 0 : set.size();
    }

    private void broadcast(Set<SseEmitter> set, ArenaEvent event) {
        for (SseEmitter emitter : set) {
            try {
                send(emitter, event);
            } catch (IOException | IllegalStateException e) {
                set.remove(emitter);
            }
        }
    }

    private static void send(SseEmitter emitter, ArenaEvent event) throws IOException {
        emitter.send(SseEmitter.event()
                .id(Long.toString(event.id()))
                .name(event.kind())
                .data(Map.of("id", event.id(), "kind", event.kind(), "payload", event.payload(), "version",
                        event.version()), MediaType.APPLICATION_JSON));
    }
}
