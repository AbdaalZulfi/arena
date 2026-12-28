package com.abdaalrana.arena.games.mlbb.heroes;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.heroes.HeroStatsSource.SourceCounter;
import com.abdaalrana.arena.games.mlbb.heroes.HeroStatsSource.SourceStats;

/**
 * Each hero's ranked win rate and counters, in our database (owner 2026-12-27, the match screen's ranked
 * hand and the hero sheet's Counters). Moonton's own ranked numbers; nothing of it is the league's.
 */
@Service
public class HeroStats {

    private final JdbcClient jdbc;
    private final Clock clock;

    /** One of our heroes and how far the win rate moves in that matchup, as a fraction. */
    public record Counter(long heroId, double edge) {
    }

    /** One hero's numbers. The lists name our heroes, best first; a hero we don't have is left out. */
    public record Stats(double winRate, List<Counter> counteredBy, List<Counter> strongAgainst) {
    }

    public HeroStats(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /**
     * Makes the stored numbers match the list, by the game's hero id; a row is written, and its time moved,
     * only when it changed. A hero the list leaves out keeps what it had, and one we don't have is skipped.
     * Returns how many rows were written. Runs in the caller's transaction.
     */
    public int store(List<SourceStats> list) {
        Map<String, Long> byExternal = byExternal();
        Map<Long, String> have = new HashMap<>();
        jdbc.sql("select character_id, win_rate || '|' || countered_by || '|' || strong_against from mlbb_hero_stats")
                .query((rs, n) -> have.put(rs.getLong(1), rs.getString(2))).list();
        int written = 0;
        for (SourceStats s : list) {
            Long hero = byExternal.get(s.externalId());
            if (hero == null) continue;
            BigDecimal rate = BigDecimal.valueOf(Math.max(0, Math.min(1, s.winRate()))).setScale(5, RoundingMode.HALF_UP);
            String against = pairs(s.counteredBy());
            String strong = pairs(s.strongAgainst());
            if ((rate.toPlainString() + "|" + against + "|" + strong).equals(have.get(hero))) continue;
            jdbc.sql("""
                    insert into mlbb_hero_stats (character_id, win_rate, countered_by, strong_against, updated_at)
                    values (:h, :w, :c, :s, :at)
                    on conflict (character_id) do update set win_rate = excluded.win_rate, countered_by = excluded.countered_by,
                        strong_against = excluded.strong_against, updated_at = excluded.updated_at""")
                    .param("h", hero).param("w", rate).param("c", against).param("s", strong)
                    .param("at", Timestamp.from(clock.instant())).update();
            written++;
        }
        return written;
    }

    private static String pairs(List<SourceCounter> list) {
        return list.stream().limit(HeroStatsSource.MAX_COUNTERS)
                .map(c -> c.heroId() + ":" + String.format(Locale.ROOT, "%.5f", c.edge()))
                .collect(Collectors.joining(","));
    }

    /** True when no hero has numbers yet although there are heroes: a refresh has them to fetch. */
    public boolean missing() {
        return jdbc.sql("select not exists (select 1 from mlbb_hero_stats) and exists (select 1 from characters where game_id = :g)")
                .param("g", MlbbModule.GAME_ID).query(Boolean.class).single();
    }

    /** Every MLBB hero's numbers, by hero id. */
    public Map<Long, Stats> all() {
        Map<String, Long> byExternal = byExternal();
        Map<Long, Stats> out = new HashMap<>();
        jdbc.sql("""
                select s.character_id, s.win_rate, s.countered_by, s.strong_against
                from mlbb_hero_stats s join characters c on c.id = s.character_id where c.game_id = :g""")
                .param("g", MlbbModule.GAME_ID)
                .query((rs, n) -> {
                    long hero = rs.getLong(1);
                    return out.put(hero, new Stats(rs.getBigDecimal(2).doubleValue(), read(rs.getString(3), hero, byExternal), read(rs.getString(4), hero, byExternal)));
                }).list();
        return out;
    }

    private static List<Counter> read(String pairs, long self, Map<String, Long> byExternal) {
        List<Counter> out = new ArrayList<>();
        if (pairs == null || pairs.isEmpty()) return out;
        for (String pair : pairs.split(",")) {
            int colon = pair.indexOf(':');
            if (colon <= 0) continue;
            Long id = byExternal.get(pair.substring(0, colon));
            if (id == null || id == self) continue;
            try {
                out.add(new Counter(id, Double.parseDouble(pair.substring(colon + 1))));
            } catch (NumberFormatException e) {
                // a row written by hand: that pair is left out
            }
        }
        return out;
    }

    private Map<String, Long> byExternal() {
        Map<String, Long> out = new HashMap<>();
        jdbc.sql("select external_id, id from characters where game_id = :g and external_id is not null and active")
                .param("g", MlbbModule.GAME_ID).query((rs, n) -> out.put(rs.getString(1), rs.getLong(2))).list();
        return out;
    }

    /** What changes when any hero's numbers do: for the guide's ETag. */
    public String version() {
        return jdbc.sql("select count(*) || ':' || coalesce(extract(epoch from max(updated_at))::text, '') from mlbb_hero_stats")
                .query(String.class).single();
    }
}
