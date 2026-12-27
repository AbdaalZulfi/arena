package com.abdaalrana.arena.games.mlbb.guide;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import com.abdaalrana.arena.games.mlbb.guide.GameTextSource.Kind;
import com.abdaalrana.arena.games.mlbb.guide.GameTextSource.SourceText;

/**
 * The game's own words for items, battle spells and talents, in our database (owner 2026-12-27). The guide
 * shows them beside our own short lines, and the app compares the game's numbers with ours.
 */
@Service
public class GameTexts {

    private final JdbcClient jdbc;
    private final Clock clock;

    /** One stored thing. stats: the game's stat lines, in its order. */
    public record Text(Kind kind, long id, String name, List<String> stats, String text) {
    }

    public GameTexts(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /**
     * Makes the stored texts match the list: a row is written, and its time moved, only when it changed, and
     * a thing the game no longer lists goes (only for a kind the list has at all). Returns how many rows
     * were written or removed. Runs in the caller's transaction.
     */
    public int store(List<SourceText> list) {
        Map<String, Text> have = new HashMap<>();
        for (Text t : all()) have.put(t.kind() + ":" + t.id(), t);
        int changed = 0;
        for (SourceText s : list) {
            Text next = new Text(s.kind(), s.id(), s.name(), s.stats(), s.text());
            Text old = have.remove(s.kind() + ":" + s.id());
            if (Objects.equals(old, next)) continue;
            jdbc.sql("""
                    insert into mlbb_game_texts (kind, external_id, name, stats, description, updated_at)
                    values (:k, :i, :n, :s, :d, :at)
                    on conflict (kind, external_id) do update set name = excluded.name, stats = excluded.stats,
                        description = excluded.description, updated_at = excluded.updated_at""")
                    .param("k", s.kind().name()).param("i", s.id()).param("n", s.name())
                    .param("s", String.join("\n", s.stats())).param("d", s.text())
                    .param("at", Timestamp.from(clock.instant())).update();
            changed++;
        }
        for (Text gone : have.values()) {
            if (list.stream().noneMatch(s -> s.kind() == gone.kind())) continue;
            changed += jdbc.sql("delete from mlbb_game_texts where kind = :k and external_id = :i")
                    .param("k", gone.kind().name()).param("i", gone.id()).update();
        }
        return changed;
    }

    public List<Text> all() {
        return jdbc.sql("select kind, external_id, name, stats, description from mlbb_game_texts order by kind, name, external_id")
                .query((rs, n) -> {
                    String stats = rs.getString(4);
                    return new Text(Kind.valueOf(rs.getString(1)), rs.getLong(2), rs.getString(3),
                            stats == null || stats.isEmpty() ? List.of() : Arrays.asList(stats.split("\n")), rs.getString(5));
                }).list();
    }

    /** True when some kind has nothing stored yet: a first start, or a kind we began to sync later. */
    public boolean incomplete() {
        return jdbc.sql("select count(distinct kind) from mlbb_game_texts").query(Long.class).single() < Kind.values().length;
    }

    /** What changes when any text does: for the guide's ETag. */
    public String version() {
        return jdbc.sql("select count(*) || ':' || coalesce(extract(epoch from max(updated_at))::text, '') from mlbb_game_texts")
                .query(String.class).single();
    }
}
