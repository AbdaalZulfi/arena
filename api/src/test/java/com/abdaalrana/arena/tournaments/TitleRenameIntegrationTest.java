package com.abdaalrana.arena.tournaments;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.abdaalrana.arena.support.IntegrationTest;

/**
 * The renames of V47 and V48 on a database that already has the old names, as production does: the tests' own
 * starts empty, so there they change nothing. Holds and tournaments point at a title's id, which must not move.
 */
class TitleRenameIntegrationTest extends IntegrationTest {

    private static final String SCHEMA = "title_rename";

    private static final Map<String, String> RENAMES = Map.of(
            "The Winter Crown", "Winter Crown",
            "The Keeper of the Lord Pit", "Lord Keeper",
            "Seven Sins Supreme", "Original Sin",
            "Crown of Greed", "Sin of Greed",
            "Crown of Lust", "Sin of Lust",
            "Maniac Monarch", "Maniac Monarch");

    @Autowired
    Flyway flyway;

    private FluentConfiguration scratch() {
        return Flyway.configure().configuration(flyway.getConfiguration()).schemas(SCHEMA).defaultSchema(SCHEMA);
    }

    @Test
    void aTitleKeepsItsRowWhenItIsRenamed() {
        try {
            scratch().target("46").load().migrate();
            sql.sql("insert into title_rename.games (id, name) values ('mlbb', 'MLBB') on conflict do nothing").update();
            Map<Long, String> expected = new HashMap<>();
            RENAMES.forEach((before, after) -> expected.put(
                    sql.sql("insert into title_rename.titles (game_id, name) values ('mlbb', :n) returning id")
                            .param("n", before).query(Long.class).single(), after));
            scratch().load().migrate();
            expected.forEach((id, after) -> assertThat(sql.sql("select name from title_rename.titles where id = :id")
                    .param("id", id).query(String.class).single()).isEqualTo(after));
            // Every new name is one the seed file knows, so the sync adds no second copy beside it.
            Set<String> seed = TitlePoolSync.readSeed("seed/mlbb/titles.csv").stream().map(TitlePoolSync.SeedTitle::name)
                    .collect(Collectors.toSet());
            assertThat(seed).containsAll(RENAMES.values());
        } finally {
            sql.sql("drop schema if exists title_rename cascade").update();
        }
    }
}
