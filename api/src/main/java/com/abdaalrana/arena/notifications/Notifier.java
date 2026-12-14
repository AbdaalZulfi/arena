package com.abdaalrana.arena.notifications;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Set;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.events.EventLog;

/**
 * Queues push notifications from inside a write (PLAN.md 3.10); they go out after it commits. Only
 * users with a login can get one (a player without a login has no app to receive it).
 */
@Service
@EnableConfigurationProperties(PushProperties.class)
public class Notifier {

    /** How long an app check-in keeps a user "in the app" (an uninstalled app stops checking in). */
    static final Duration APP_FRESH = Duration.ofDays(30);

    private final ApplicationEventPublisher publisher;
    private final JdbcClient jdbc;
    private final Clock clock;
    private final EventLog events;

    public Notifier(ApplicationEventPublisher publisher, JdbcClient jdbc, Clock clock, EventLog events) {
        this.publisher = publisher;
        this.jdbc = jdbc;
        this.clock = clock;
        this.events = events;
    }

    /**
     * To these users (those with a login). Those whose Android app has push on get it in the app only
     * (user decision 2026-12-14: app first, never twice); everyone else on every device they switched on.
     */
    public void toUsers(Collection<Long> userIds, String heading, String body, String path) {
        List<Long> ids = withLogin(userIds);
        if (ids.isEmpty()) return;
        Set<Long> app = Set.copyOf(jdbc.sql("select id from users where id in (:ids) and push_app_at > :fresh")
                .param("ids", ids).param("fresh", Timestamp.from(clock.instant().minus(APP_FRESH)))
                .query(Long.class).list());
        List<Long> inApp = ids.stream().filter(app::contains).toList();
        List<Long> elsewhere = ids.stream().filter(id -> !app.contains(id)).toList();
        if (!inApp.isEmpty()) publisher.publishEvent(new PushMessage(inApp, heading, body, path, true));
        if (!elsewhere.isEmpty()) publisher.publishEvent(new PushMessage(elsewhere, heading, body, path, false));
    }

    /** To the Android app only (a new APK): browsers and iPhones don't need it. */
    public void toAndroidApps(Collection<Long> userIds, String heading, String body, String path) {
        List<Long> ids = withLogin(userIds);
        if (!ids.isEmpty()) publisher.publishEvent(new PushMessage(ids, heading, body, path, true));
    }

    public boolean inApp(Long userId) {
        return jdbc.sql("select coalesce(push_app_at > :fresh, false) from users where id = :u")
                .param("u", userId).param("fresh", Timestamp.from(clock.instant().minus(APP_FRESH)))
                .query(Boolean.class).optional().orElse(false);
    }

    /**
     * The Android app's check-in: on refreshes the time (every start), off clears it. Only a change
     * between on and off is recorded as an event; a routine check-in isn't news.
     */
    @Transactional
    public void setApp(Long userId, boolean on) {
        boolean before = inApp(userId);
        jdbc.sql("update users set push_app_at = :at where id = :u")
                .param("at", on ? Timestamp.from(clock.instant()) : null).param("u", userId).update();
        if (before != on) events.record(null, userId, on ? "push.app-on" : "push.app-off", java.util.Map.of("userId", userId));
    }

    /** To the league's active members, except some (the one who did it, or those told separately). */
    public void toLeague(Long leagueId, Collection<Long> except, String heading, String body, String path) {
        List<Long> ids = new ArrayList<>(activeMembers(leagueId));
        ids.removeAll(Set.copyOf(except));
        toUsers(ids, heading, body, path);
    }

    public List<Long> activeMembers(Long leagueId) {
        return jdbc.sql("select user_id from league_members where league_id = :league and active order by sort_order, user_id")
                .param("league", leagueId).query(Long.class).list();
    }

    private List<Long> withLogin(Collection<Long> userIds) {
        List<Long> distinct = userIds.stream().filter(java.util.Objects::nonNull).distinct().toList();
        if (distinct.isEmpty()) return List.of();
        return jdbc.sql("select id from users where id in (:ids) and username is not null order by id")
                .param("ids", distinct).query(Long.class).list();
    }
}
