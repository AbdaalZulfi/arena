package com.abdaalrana.arena.tournaments;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.tournaments.TitlePoolSync.SeedTitle;

class TitleRetirementIntegrationTest extends IntegrationTest {

    @Autowired
    TitlePoolSync sync;

    private Instant retiredAt(String name) {
        return sql.sql("select retired_at from titles where game_id = 'mlbb' and name = :n").param("n", name)
                .query(Instant.class).optional().orElse(null);
    }

    @Test
    void theSeedFileReadsTheRetiredColumn() {
        assertThat(TitlePoolSync.parse("t", "name,retired\nA,yes\nB,\nC\n"))
                .containsExactly(new SeedTitle("A", true), new SeedTitle("B", false), new SeedTitle("C", false));
        assertThat(TitlePoolSync.parse("t", "name\nA\n")).containsExactly(new SeedTitle("A", false));
    }

    @Test
    void retiringNeverTouchesATitleThatWasPlayedFor() {
        // The shipped seed retires 50 titles, and none that a tournament was played for.
        assertThat(retiredAt("The Wolf King")).isNotNull();
        assertThat(retiredAt("Maniac Monarch")).isNull();

        League league = newLeague();
        long played = announceTournament(league, null);
        String playedName = sql.sql("select t.name from titles t join tournaments x on x.title_id = t.id where x.id = :id")
                .param("id", played).query(String.class).single();
        sql.sql("update titles set retired_at = null where name = :n").param("n", playedName).update();
        // A title nothing was ever played for. One the seed retired: tournaments only draw from the active
        // ones, and the tests share a database, so every active title may have been played for by now.
        String spare = sql.sql("""
                select name from titles where game_id = 'mlbb' and retired_at is not null
                and id not in (select title_id from tournaments) and id not in (select title_id from title_holds)
                order by id limit 1""").query(String.class).single();
        sql.sql("update titles set retired_at = null where name = :n").param("n", spare).update();
        try {
            invokeRetire(List.of(new SeedTitle(playedName, true), new SeedTitle(spare, true)));
            assertThat(retiredAt(playedName)).isNull();
            assertThat(retiredAt(spare)).isNotNull();
            // Taken off the list: it comes back.
            invokeRetire(List.of(new SeedTitle(spare, false)));
            assertThat(retiredAt(spare)).isNull();
        } finally {
            // As the seed has it.
            sql.sql("update titles set retired_at = now() where name = :n").param("n", spare).update();
        }
    }

    private void invokeRetire(List<SeedTitle> seed) {
        sync.retire("mlbb", seed);
    }
}
