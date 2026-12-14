package com.abdaalrana.arena.releases;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.common.ApiNullable;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.notifications.Notifier;

/**
 * Which Android app is current (PLAN.md 3.10, user decision 2026-12-14): so an older app can say "a
 * new Arena app is ready", and so a new APK reaches everyone by push instead of a group chat.
 */
@Service
public class AppReleases {

    static final String ANDROID = "android";

    /** latestRuntime: the current app. updateAvailable: this app is an older, known one. known: it's on record. */
    public record AndroidAppDto(@ApiNullable String latestRuntime, boolean updateAvailable, boolean known) {
    }

    private final JdbcClient jdbc;
    private final EventLog events;
    private final Notifier notifier;
    private final Clock clock;

    public AppReleases(JdbcClient jdbc, EventLog events, Notifier notifier, Clock clock) {
        this.jdbc = jdbc;
        this.events = events;
        this.notifier = notifier;
        this.clock = clock;
    }

    /**
     * An app is out of date only when it's a known, older release. An app that isn't on record yet
     * (a new APK the admin is trying before announcing) never sees the banner.
     */
    @Transactional(readOnly = true)
    public AndroidAppDto android(String runtime) {
        String latest = latest();
        boolean known = runtime != null && jdbc.sql("select count(*) from app_releases where platform = :p and runtime_version = :r")
                .param("p", ANDROID).param("r", runtime).query(Integer.class).single() > 0;
        return new AndroidAppDto(latest, known && latest != null && !latest.equals(runtime), known);
    }

    /** The admin announces the app they're running: it becomes current and Android phones hear about it. */
    @Transactional
    public AndroidAppDto announce(String runtime, AuthUser admin) {
        if (android(runtime).known()) {
            throw ApiException.conflict("ALREADY_ANNOUNCED", "This version of the app has been announced already.");
        }
        jdbc.sql("insert into app_releases (platform, runtime_version, released_at, released_by) values (:p, :r, :at, :by)")
                .param("p", ANDROID).param("r", runtime).param("at", Timestamp.from(clock.instant())).param("by", admin.id())
                .update();
        events.record(null, admin.id(), "app.released", Map.of("platform", ANDROID, "runtimeVersion", runtime));
        List<Long> everyone = jdbc.sql("select id from users where username is not null and id <> :me order by id")
                .param("me", admin.id()).query(Long.class).list();
        notifier.toAndroidApps(everyone, "New Arena app", "Tap, then Install. Your sign-in stays.", "/");
        return android(runtime);
    }

    private String latest() {
        return jdbc.sql("select runtime_version from app_releases where platform = :p order by released_at desc, id desc limit 1")
                .param("p", ANDROID).query(String.class).optional().orElse(null);
    }
}
