package com.abdaalrana.arena.games.mlbb.heroes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.sql.Timestamp;
import java.time.Duration;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.games.mlbb.heroes.HeroStatsSource.SourceCounter;
import com.abdaalrana.arena.games.mlbb.heroes.HeroStatsSource.SourceStats;
import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.users.UserRole;

/** Ranked win rates and counters (owner 2026-12-27): stored by a refresh by the game's hero id, served with the guide as our heroes. */
@Transactional
class HeroStatsIntegrationTest extends IntegrationTest {

    @Autowired
    HeroStatsRefresh refresh;

    @Autowired
    HeroStats stats;

    private long hero(String name, String externalId) {
        var c = characters.findByGameIdAndName("mlbb", name).orElseThrow();
        c.setExternalId(externalId);
        return characters.saveAndFlush(c).getId(); // flushed: the store reads with plain SQL
    }

    @Test
    void numbersAreStoredByTheGamesIdAndServedAsOurHeroes() {
        seed.run();
        String token = accessToken(createUser(UserRole.PLAYER));
        sql.sql("delete from mlbb_hero_stats").update();
        long xavier = hero("Xavier", "9115");
        long vale = hero("Vale", "9023");
        long alice = hero("Tigreal", "9004");
        Timestamp now = Timestamp.from(clock.instant());
        sql.sql("insert into mlbb_hero_skills (character_id, slot, name, cooldown, description, updated_at) values (:h, 0, 'P', '', 'Text.', :at)")
                .param("h", xavier).param("at", now).update();
        assertThat(refresh.available()).isFalse(); // no source in tests
        assertThat(stats.missing()).isTrue();

        SourceStats one = new SourceStats("9115", 0.534458, List.of(new SourceCounter("9023", 0.043224), new SourceCounter("404", 0.03), new SourceCounter("9115", 0.02)),
                List.of(new SourceCounter("9004", 0.054011)));
        assertThat(refresh.run(() -> List.of(one, new SourceStats("777", 0.5, List.of(), List.of())))).isEqualTo(1); // a hero we don't have is skipped
        assertThat(stats.missing()).isFalse();
        HeroStats.Stats stored = stats.all().get(xavier);
        assertThat(stored.winRate()).isCloseTo(0.53446, within(0.000001));
        // A hero we don't have, and the hero itself, are left out of its lists.
        assertThat(stored.counteredBy()).containsExactly(new HeroStats.Counter(vale, 0.04322));
        assertThat(stored.strongAgainst()).containsExactly(new HeroStats.Counter(alice, 0.05401));

        JsonNode listed = null;
        for (JsonNode h : read(get("/v1/mlbb/guide", token)).get("heroes")) if (h.get("heroId").asLong() == xavier) listed = h;
        assertThat(listed.get("winRate").asDouble()).isCloseTo(0.53446, within(0.000001));
        assertThat(listed.get("counters")).hasSize(2);
        assertThat(listed.get("counters").get(0).get("kind").asString()).isEqualTo("COUNTERED_BY");
        assertThat(listed.get("counters").get(0).get("heroId").asLong()).isEqualTo(vale);
        assertThat(listed.get("counters").get(1).get("kind").asString()).isEqualTo("STRONG");
        assertThat(listed.get("counters").get(1).get("edge").asDouble()).isCloseTo(0.05401, within(0.000001));

        // The same numbers again, later: nothing is rewritten. A changed win rate rewrites the row.
        Timestamp first = sql.sql("select updated_at from mlbb_hero_stats where character_id = :h").param("h", xavier).query(Timestamp.class).single();
        clock.advance(Duration.ofDays(7));
        assertThat(refresh.run(() -> List.of(one))).isZero();
        assertThat(refresh.run(() -> List.of(new SourceStats("9115", 0.51, one.counteredBy(), one.strongAgainst())))).isEqualTo(1);
        assertThat(sql.sql("select updated_at from mlbb_hero_stats where character_id = :h").param("h", xavier).query(Timestamp.class).single()).isAfter(first);
    }
}
