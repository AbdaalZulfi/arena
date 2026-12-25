package com.abdaalrana.arena.games.mlbb.heroes;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import com.abdaalrana.arena.common.ArenaProperties;
import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.SourceSkill;

/**
 * Each hero's skills, in our database (owner 2026-12-24, the guide): the hero sync stores the text that
 * comes with Moonton's hero list, and each skill's icon is downloaded once, the way portraits are (only
 * from the allowed hosts; a new or changed address is fetched, an unchanged one never again; one failed
 * download never stops the rest and keeps the picture it had).
 */
@Service
public class HeroSkills {

    private static final Logger log = LoggerFactory.getLogger(HeroSkills.class);

    private final JdbcClient jdbc;
    private final Optional<PortraitDownloader> downloader;
    private final Clock clock;
    private final Duration gap;

    /** One stored skill; iconAt is null while it has no picture. */
    public record Skill(long heroId, int slot, String name, String cooldown, String description, Instant iconAt) {
    }

    /** A stored icon. */
    public record Icon(String contentType, byte[] bytes, Instant fetchedAt) {
    }

    private record Row(String name, String cooldown, String description, String iconUrl) {
    }

    public HeroSkills(JdbcClient jdbc, Optional<PortraitDownloader> downloader, Clock clock, ArenaProperties props) {
        this.jdbc = jdbc;
        this.downloader = downloader;
        this.clock = clock;
        Duration configured = props.connectors().mlbbHeroes().gap();
        this.gap = configured == null ? Duration.ZERO : configured;
    }

    /**
     * Makes the hero's stored skills match the list's: a slot whose name, cooldown, text or icon address
     * changed is rewritten (its picture stays until the new one is downloaded), slots the hero no longer
     * has are removed. A list without skills changes nothing: the hero keeps what it had. Returns how many
     * rows changed. Runs in the caller's transaction.
     */
    public int store(long heroId, List<SourceSkill> skills) {
        if (skills == null || skills.isEmpty()) return 0;
        Map<Integer, Row> have = new HashMap<>();
        jdbc.sql("select slot, name, cooldown, description, icon_url from mlbb_hero_skills where character_id = :h").param("h", heroId)
                .query((rs, n) -> have.put(rs.getInt(1), new Row(rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5)))).list();
        Timestamp now = Timestamp.from(clock.instant());
        int count = Math.min(skills.size(), HeroSource.MAX_SKILLS);
        int changed = 0;
        for (int slot = 0; slot < count; slot++) {
            SourceSkill s = skills.get(slot);
            Row next = new Row(s.name(), s.cooldown() == null ? "" : s.cooldown(), s.description(), s.iconUrl());
            if (next.equals(have.get(slot))) continue;
            jdbc.sql("""
                    insert into mlbb_hero_skills (character_id, slot, name, cooldown, description, icon_url, updated_at)
                    values (:h, :s, :n, :c, :d, :u, :at)
                    on conflict (character_id, slot) do update set name = excluded.name, cooldown = excluded.cooldown,
                        description = excluded.description, icon_url = excluded.icon_url, updated_at = excluded.updated_at""")
                    .param("h", heroId).param("s", slot).param("n", next.name()).param("c", next.cooldown())
                    .param("d", next.description()).param("u", next.iconUrl()).param("at", now).update();
            changed++;
        }
        changed += jdbc.sql("delete from mlbb_hero_skills where character_id = :h and slot >= :n").param("h", heroId).param("n", count).update();
        return changed;
    }

    /** True when a refresh has work: no skills stored yet, or an icon whose address is new or changed. */
    public boolean needsRefresh() {
        return jdbc.sql("""
                select not exists (select 1 from mlbb_hero_skills)
                    or exists (select 1 from mlbb_hero_skills where icon_url is not null and icon_url is distinct from icon_source_url)""")
                .query(Boolean.class).single();
    }

    /**
     * Downloads every skill icon whose address is new or changed (the same address is fetched once, however
     * many skills share it). Returns how many skills got a picture. Call outside a transaction.
     */
    public int refreshIcons() {
        if (downloader.isEmpty()) return 0;
        record Pending(long heroId, int slot, String url) {
        }
        List<Pending> pending = jdbc.sql("""
                select character_id, slot, icon_url from mlbb_hero_skills
                where icon_url is not null and icon_url is distinct from icon_source_url order by character_id, slot""")
                .query((rs, n) -> new Pending(rs.getLong(1), rs.getInt(2), rs.getString(3))).list();
        Map<String, Optional<PortraitDownloader.Image>> fetched = new HashMap<>();
        int saved = 0;
        for (Pending p : pending) {
            Optional<PortraitDownloader.Image> image = fetched.get(p.url());
            if (image == null) {
                if (!fetched.isEmpty()) pause();
                // Made small before it is stored: a few arrive over a megabyte, and the app draws them at 44 px.
                image = downloader.get().download(p.url(), IconShrink.SOURCE_MAX_BYTES).flatMap(IconShrink::small);
                fetched.put(p.url(), image);
            }
            if (image.isEmpty()) continue;
            jdbc.sql("""
                    update mlbb_hero_skills set icon_source_url = :u, icon_content_type = :t, icon_bytes = :b, icon_fetched_at = :at
                    where character_id = :h and slot = :s and icon_url = :u""")
                    .param("u", p.url()).param("t", image.get().contentType()).param("b", image.get().bytes())
                    .param("at", Timestamp.from(clock.instant())).param("h", p.heroId()).param("s", p.slot()).update();
            saved++;
        }
        if (saved > 0) log.info("Stored {} skill icons.", saved);
        return saved;
    }

    /** Every MLBB hero's skills, by hero then slot. */
    public List<Skill> all() {
        return jdbc.sql("""
                select s.character_id, s.slot, s.name, s.cooldown, s.description, s.icon_fetched_at
                from mlbb_hero_skills s join characters c on c.id = s.character_id
                where c.game_id = :g order by s.character_id, s.slot""")
                .param("g", MlbbModule.GAME_ID)
                .query((rs, n) -> new Skill(rs.getLong(1), rs.getInt(2), rs.getString(3), rs.getString(4), rs.getString(5),
                        rs.getTimestamp(6) == null ? null : rs.getTimestamp(6).toInstant()))
                .list();
    }

    /** What changes when any skill's text or picture does: for the guide's ETag. */
    public String version() {
        return jdbc.sql("""
                select count(*) || ':' || coalesce(extract(epoch from max(updated_at))::text, '')
                    || ':' || coalesce(extract(epoch from max(icon_fetched_at))::text, '') || ':' || count(icon_fetched_at)
                from mlbb_hero_skills""").query(String.class).single();
    }

    /** When the skill's icon was stored (its version), without reading its bytes. */
    public Optional<Instant> findIconFetchedAt(long heroId, int slot) {
        return jdbc.sql("select icon_fetched_at from mlbb_hero_skills where character_id = :h and slot = :s and icon_bytes is not null")
                .param("h", heroId).param("s", slot).query((rs, n) -> rs.getTimestamp(1).toInstant()).optional();
    }

    public Optional<Icon> findIcon(long heroId, int slot) {
        return jdbc.sql("""
                select icon_content_type, icon_bytes, icon_fetched_at from mlbb_hero_skills
                where character_id = :h and slot = :s and icon_bytes is not null""")
                .param("h", heroId).param("s", slot)
                .query((rs, n) -> new Icon(rs.getString(1), rs.getBytes(2), rs.getTimestamp(3).toInstant())).optional();
    }

    private void pause() {
        if (gap.isZero() || gap.isNegative()) return;
        try {
            Thread.sleep(gap.toMillis());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
