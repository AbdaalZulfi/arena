package com.abdaalrana.arena.games.mlbb.cards;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

import org.jobrunr.jobs.annotations.Job;
import org.jobrunr.scheduling.JobScheduler;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import com.abdaalrana.arena.common.ArenaProperties;
import com.abdaalrana.arena.games.mlbb.heroes.PortraitDownloader;

/**
 * The battle spells' icons, in our database (owner 2026-12-18), the way hero portraits are: MLBB_SPELL_ICONS
 * lists where each one is ("Execute=https://…,Flicker=https://…"), the server downloads a new or changed
 * one once, at start, through the portrait downloader (only its allowed hosts, images only, 1 MB at most),
 * and the app asks only our API. Not configured, or a spell without an address: no icon, and the app
 * draws a plain mark.
 */
@Service
public class SpellIcons {

    private static final Logger log = LoggerFactory.getLogger(SpellIcons.class);

    private final Optional<PortraitDownloader> downloader;
    private final JdbcClient jdbc;
    private final JobScheduler jobs;
    private final Clock clock;
    private final Map<String, String> sources;
    private final Duration gap;

    /** A stored icon. */
    public record Icon(String contentType, byte[] bytes, Instant fetchedAt) {
    }

    public SpellIcons(Optional<PortraitDownloader> downloader, JdbcClient jdbc, JobScheduler jobs, Clock clock, ArenaProperties props) {
        this.downloader = downloader;
        this.jdbc = jdbc;
        this.jobs = jobs;
        this.clock = clock;
        this.sources = parse(props.connectors().mlbbHeroes().spellIcons());
        Duration g = props.connectors().mlbbHeroes().gap();
        this.gap = g == null ? Duration.ZERO : g;
    }

    /** "Name=url,Name=url" into the spells we know; anything else is ignored. */
    static Map<String, String> parse(String configured) {
        Map<String, String> out = new LinkedHashMap<>();
        if (configured == null) return out;
        for (String pair : configured.split(",")) {
            int at = pair.indexOf('=');
            if (at <= 0) continue;
            String name = pair.substring(0, at).trim();
            String url = pair.substring(at + 1).trim();
            if (BattleSpells.ALL.contains(name) && !url.isEmpty()) out.put(name, url);
        }
        return out;
    }

    private Map<String, String> stored() {
        Map<String, String> out = new LinkedHashMap<>();
        jdbc.sql("select name, source_url from mlbb_spell_icons").query((rs, n) -> out.put(rs.getString(1), rs.getString(2))).list();
        return out;
    }

    /** A server missing an icon it has an address for fetches it at start, in the background. */
    @EventListener(ApplicationReadyEvent.class)
    public void firstRun() {
        if (downloader.isEmpty() || sources.isEmpty()) return;
        Map<String, String> have = stored();
        if (sources.entrySet().stream().anyMatch(e -> !e.getValue().equals(have.get(e.getKey())))) jobs.<SpellIcons>enqueue(s -> s.refresh());
    }

    /** Downloads every new or changed icon; one that fails keeps what it had. Returns how many were stored. */
    @Job(name = "Battle spell icons", retries = 2)
    public int refresh() {
        if (downloader.isEmpty()) return 0;
        Map<String, String> have = stored();
        int saved = 0;
        boolean first = true;
        for (Map.Entry<String, String> e : sources.entrySet()) {
            if (e.getValue().equals(have.get(e.getKey()))) continue;
            if (!first) pause();
            first = false;
            Optional<PortraitDownloader.Image> image = downloader.get().download(e.getValue());
            if (image.isEmpty()) continue;
            jdbc.sql("""
                    insert into mlbb_spell_icons (name, content_type, bytes, source_url, fetched_at) values (:n, :t, :b, :u, :at)
                    on conflict (name) do update set content_type = excluded.content_type, bytes = excluded.bytes,
                        source_url = excluded.source_url, fetched_at = excluded.fetched_at""")
                    .param("n", e.getKey()).param("t", image.get().contentType()).param("b", image.get().bytes())
                    .param("u", e.getValue()).param("at", Timestamp.from(clock.instant())).update();
            saved++;
        }
        if (saved > 0) log.info("Stored {} battle spell icons.", saved);
        return saved;
    }

    /** When the icon was stored (its version), without reading its bytes. */
    public Optional<Instant> findFetchedAt(String name) {
        return jdbc.sql("select fetched_at from mlbb_spell_icons where name = :n").param("n", name)
                .query((rs, n) -> rs.getTimestamp(1).toInstant()).optional();
    }

    public Optional<Icon> find(String name) {
        return jdbc.sql("select content_type, bytes, fetched_at from mlbb_spell_icons where name = :n").param("n", name)
                .query((rs, n) -> new Icon(rs.getString(1), rs.getBytes(2), rs.getTimestamp(3).toInstant())).optional();
    }

    private void pause() {
        if (gap.isZero() || gap.isNegative()) return;
        try {
            Thread.sleep(gap.toMillis());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        }
    }
}
