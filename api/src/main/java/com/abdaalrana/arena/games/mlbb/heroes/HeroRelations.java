package com.abdaalrana.arena.games.mlbb.heroes;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.RelationKind;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.SourceRelation;

/**
 * Which heroes a hero is strong against and weak against, as the game itself says, with its one sentence
 * why (owner 2026-12-27, the guide's counters). The hero sync stores them as they come with Moonton's hero
 * list; nothing of it is worked out by us, and it carries no win rates.
 */
@Service
public class HeroRelations {

    private final JdbcClient jdbc;
    private final Clock clock;

    /** One stored list. heroIds: our heroes, in the game's order; a hero the game names that we don't have is left out. */
    public record Relation(RelationKind kind, String text, List<Long> heroIds) {
    }

    public HeroRelations(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /**
     * Makes the hero's stored lists match the game's; a row is written, and its time moved, only when it
     * changed. A hero the list says nothing about keeps what it had. Returns how many rows were written.
     * Runs in the caller's transaction.
     */
    public int store(long heroId, List<SourceRelation> relations) {
        int written = 0;
        for (SourceRelation r : relations) {
            String targets = String.join(",", r.targetIds());
            Optional<String> have = jdbc.sql("select description || '|' || targets from mlbb_hero_relations where character_id = :h and kind = :k")
                    .param("h", heroId).param("k", r.kind().name()).query(String.class).optional();
            if (have.isPresent() && have.get().equals(r.text() + "|" + targets)) continue;
            jdbc.sql("""
                    insert into mlbb_hero_relations (character_id, kind, description, targets, updated_at)
                    values (:h, :k, :d, :t, :at)
                    on conflict (character_id, kind) do update set description = excluded.description, targets = excluded.targets,
                        updated_at = excluded.updated_at""")
                    .param("h", heroId).param("k", r.kind().name()).param("d", r.text()).param("t", targets)
                    .param("at", Timestamp.from(clock.instant())).update();
            written++;
        }
        return written;
    }

    /** True when no hero has relations yet although there are heroes: a refresh has them to fetch. */
    public boolean missing() {
        return jdbc.sql("select not exists (select 1 from mlbb_hero_relations) and exists (select 1 from characters where game_id = :g)")
                .param("g", MlbbModule.GAME_ID).query(Boolean.class).single();
    }

    /** Every MLBB hero's lists, by hero id, strong first. */
    public Map<Long, List<Relation>> all() {
        Map<String, Long> byExternal = new HashMap<>();
        jdbc.sql("select external_id, id from characters where game_id = :g and external_id is not null and active")
                .param("g", MlbbModule.GAME_ID).query((rs, n) -> byExternal.put(rs.getString(1), rs.getLong(2))).list();
        Map<Long, List<Relation>> out = new HashMap<>();
        jdbc.sql("""
                select r.character_id, r.kind, r.description, r.targets
                from mlbb_hero_relations r join characters c on c.id = r.character_id
                where c.game_id = :g order by r.character_id, r.kind""")
                .param("g", MlbbModule.GAME_ID)
                .query((rs, n) -> {
                    long hero = rs.getLong(1);
                    List<Long> ids = new ArrayList<>();
                    for (String external : rs.getString(4).split(",")) {
                        Long id = byExternal.get(external.trim());
                        if (id != null && id != hero && !ids.contains(id)) ids.add(id);
                    }
                    return out.computeIfAbsent(hero, h -> new ArrayList<>()).add(new Relation(RelationKind.valueOf(rs.getString(2)), rs.getString(3), ids));
                }).list();
        return out;
    }

    /** What changes when any hero's lists do: for the guide's ETag. */
    public String version() {
        return jdbc.sql("select count(*) || ':' || coalesce(extract(epoch from max(updated_at))::text, '') from mlbb_hero_relations")
                .query(String.class).single();
    }
}
