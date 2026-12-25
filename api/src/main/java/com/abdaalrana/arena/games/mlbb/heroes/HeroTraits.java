package com.abdaalrana.arena.games.mlbb.heroes;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.SourceTraits;

/**
 * What the game says each hero is like, in our database (owner 2026-12-25, the guide by items): its
 * speciality words and its four ratings out of 100. The hero sync stores them as they come with Moonton's
 * hero list, like the skills; the guide's rules read them (a burst hero, a hero with a lot of health).
 */
@Service
public class HeroTraits {

    private final JdbcClient jdbc;
    private final Clock clock;

    /** One hero's stored traits; a rating is null when the list had none. */
    public record Traits(List<String> specialities, Integer durability, Integer offense, Integer abilityEffects, Integer difficulty) {
    }

    public HeroTraits(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /**
     * Makes the hero's stored traits match the list's; the row is written, and its time moved, only when
     * something changed. A list without traits changes nothing: the hero keeps what it had. Returns whether
     * anything was written. Runs in the caller's transaction.
     */
    public boolean store(long heroId, SourceTraits traits) {
        if (traits == null || traits.isEmpty()) return false;
        Traits next = new Traits(traits.specialities(), traits.durability(), traits.offense(), traits.abilityEffects(), traits.difficulty());
        Optional<Traits> have = jdbc.sql("select specialities, durability, offense, ability_effects, difficulty from mlbb_hero_traits where character_id = :h")
                .param("h", heroId).query((rs, n) -> read(rs, 1)).optional();
        if (have.isPresent() && have.get().equals(next)) return false;
        jdbc.sql("""
                insert into mlbb_hero_traits (character_id, specialities, durability, offense, ability_effects, difficulty, updated_at)
                values (:h, :s, :du, :o, :a, :di, :at)
                on conflict (character_id) do update set specialities = excluded.specialities, durability = excluded.durability,
                    offense = excluded.offense, ability_effects = excluded.ability_effects, difficulty = excluded.difficulty,
                    updated_at = excluded.updated_at""")
                .param("h", heroId).param("s", String.join(",", next.specialities()))
                .param("du", next.durability()).param("o", next.offense()).param("a", next.abilityEffects()).param("di", next.difficulty())
                .param("at", Timestamp.from(clock.instant())).update();
        return true;
    }

    /** True when no hero has traits yet although there are heroes: a refresh has them to fetch. */
    public boolean missing() {
        return jdbc.sql("select not exists (select 1 from mlbb_hero_traits) and exists (select 1 from characters where game_id = :g)")
                .param("g", MlbbModule.GAME_ID).query(Boolean.class).single();
    }

    /** Every MLBB hero's traits, by hero id. */
    public Map<Long, Traits> all() {
        Map<Long, Traits> out = new HashMap<>();
        jdbc.sql("""
                select t.character_id, t.specialities, t.durability, t.offense, t.ability_effects, t.difficulty
                from mlbb_hero_traits t join characters c on c.id = t.character_id where c.game_id = :g""")
                .param("g", MlbbModule.GAME_ID)
                .query((rs, n) -> out.put(rs.getLong(1), read(rs, 2))).list();
        return out;
    }

    /** What changes when any hero's traits do: for the guide's ETag. */
    public String version() {
        return jdbc.sql("select count(*) || ':' || coalesce(extract(epoch from max(updated_at))::text, '') from mlbb_hero_traits")
                .query(String.class).single();
    }

    private static Traits read(ResultSet rs, int first) throws SQLException {
        String words = rs.getString(first);
        List<String> specialities = words == null || words.isEmpty() ? List.of() : Arrays.stream(words.split(",")).filter(w -> !w.isBlank()).toList();
        return new Traits(specialities, number(rs, first + 1), number(rs, first + 2), number(rs, first + 3), number(rs, first + 4));
    }

    private static Integer number(ResultSet rs, int column) throws SQLException {
        int v = rs.getInt(column);
        return rs.wasNull() ? null : v;
    }
}
