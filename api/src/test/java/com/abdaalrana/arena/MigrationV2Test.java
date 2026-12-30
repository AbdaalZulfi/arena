package com.abdaalrana.arena;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;

import javax.sql.DataSource;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

import com.abdaalrana.arena.support.IntegrationTest;

/**
 * V2 runs against live V1 data on the VPS, so it gets its own test: build a V1 database in a
 * separate schema, fill it the way V1 stored things, migrate to V2 and check nothing was lost.
 */
class MigrationV2Test extends IntegrationTest {

    private static final String S = "v2check";

    @Autowired
    private DataSource dataSource;

    private JdbcTemplate jdbc;
    private SingleConnectionDataSource connection;

    @AfterEach
    void dropSchema() {
        if (connection != null) {
            // Pooled connections keep session settings: put the search path back before returning it.
            jdbc.execute("reset search_path");
            connection.destroy();
        }
        new JdbcTemplate(dataSource).execute("drop schema if exists " + S + " cascade");
    }

    @Test
    void v2MergesPeopleIntoUsersWithoutLosingAnything() throws Exception {
        flyway("1").migrate();
        // One connection with the test schema first on the search path, for the data steps below.
        connection = new SingleConnectionDataSource(dataSource.getConnection(), true);
        jdbc = new JdbcTemplate(connection);
        jdbc.execute("set search_path to " + S);

        // --- V1 data: Abdaal (admin login), Rauf (player login + MLBB account), Arsalan and Guest (no login).
        exec("insert into games (id, name) values ('mlbb', 'MLBB')");
        long abdaal = id("insert into people (name) values ('Abdaal') returning id");
        long rauf = id("insert into people (name) values ('Rauf') returning id");
        long arsalan = id("insert into people (name) values ('Arsalan') returning id");
        long guest = id("insert into people (name) values ('Guest') returning id");
        exec("insert into users (username, password_hash, role, person_id, must_change_password) values "
                + "('abdaal', 'h1', 'ADMIN', " + abdaal + ", false), ('rauf', 'h2', 'PLAYER', " + rauf + ", true)");
        exec("insert into game_accounts (person_id, game_id, external_id, display_name) values (" + rauf
                + ", 'mlbb', '123:45', 'RaufIGN')");
        long league = id("insert into leagues (game_id, name) values ('mlbb', 'Seven Sins') returning id");
        exec("insert into league_members (league_id, person_id, sort_order) values (" + league + ", " + abdaal + ", 0), ("
                + league + ", " + rauf + ", 1), (" + league + ", " + arsalan + ", 2)");
        exec("insert into roles (league_id, name, sort_order, color, icon) values (" + league
                + ", 'Fighter', 0, '#E4574A', 'sword'), (" + league + ", 'Tank', 1, '#123456', 'shield')");
        long season = id("insert into seasons (league_id, name, is_current) values (" + league + ", 'Season 1', true) returning id");
        long brody = id("insert into characters (game_id, name, primary_role, image_path) values ('mlbb', 'Brody', 'Marksman', 'x.jpg') returning id");
        exec("insert into matches (league_id, season_id, match_no, role, person1_id, character1_id, person2_id, character2_id, winner_id, score1, score2, source) values "
                + "(" + league + ", " + season + ", 1, 'Fighter', " + abdaal + ", " + brody + ", " + rauf + ", " + brody + ", " + rauf + ", 1, 1, 'seed'),"
                + "(" + league + ", " + season + ", 2, 'Tank', " + rauf + ", null, " + arsalan + ", null, " + arsalan + ", 0, 3, 'seed')");

        flyway(null).migrate();

        // --- Users: four players, two with logins; roles and flags kept.
        List<Map<String, Object>> users = jdbc.queryForList(
                "select name, username, password_hash, role, must_change_password from " + S + ".users order by name");
        assertThat(users).extracting(u -> u.get("name")).containsExactly("Abdaal", "Arsalan", "Guest", "Rauf");
        Map<String, Map<String, Object>> byName = new java.util.HashMap<>();
        users.forEach(u -> byName.put((String) u.get("name"), u));
        assertThat(byName.get("Abdaal")).containsEntry("username", "abdaal").containsEntry("role", "ADMIN")
                .containsEntry("password_hash", "h1");
        assertThat(byName.get("Rauf")).containsEntry("username", "rauf").containsEntry("must_change_password", true);
        assertThat(byName.get("Arsalan").get("username")).isNull();
        assertThat(byName.get("Guest").get("password_hash")).isNull();

        // --- Every reference now points at the right user (checked by name, not id).
        assertThat(names("select u.name from " + S + ".league_members m join " + S
                + ".users u on u.id = m.user_id order by m.sort_order")).containsExactly("Abdaal", "Rauf", "Arsalan");
        assertThat(names("select u.name from " + S + ".game_accounts g join " + S + ".users u on u.id = g.user_id"))
                .containsExactly("Rauf");
        List<Map<String, Object>> matches = jdbc.queryForList("select m.match_no, p1.name p1, p2.name p2, w.name w from "
                + S + ".matches m join " + S + ".users p1 on p1.id = m.player1_id join " + S
                + ".users p2 on p2.id = m.player2_id join " + S + ".users w on w.id = m.winner_id order by m.match_no");
        assertThat(matches).hasSize(2);
        assertThat(matches.get(0)).containsEntry("p1", "Abdaal").containsEntry("p2", "Rauf").containsEntry("w", "Rauf");
        assertThat(matches.get(1)).containsEntry("p1", "Rauf").containsEntry("p2", "Arsalan").containsEntry("w", "Arsalan");

        // --- People and upload columns are gone; default role styling moved to the new design, custom kept.
        assertThat(jdbc.queryForObject("select count(*) from information_schema.tables where table_schema = '" + S
                + "' and table_name = 'people'", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from information_schema.columns where table_schema = '" + S
                + "' and table_name = 'characters' and column_name = 'image_path'", Integer.class)).isZero();
        assertThat(jdbc.queryForList("select name, color, icon from " + S + ".roles order by sort_order"))
                .extracting(r -> r.get("name") + " " + r.get("color") + " " + r.get("icon"))
                // Every later migration ran too: V41 gave the default Fighter the game's own red, and left the custom Tank.
                .containsExactly("Fighter #E8232E swords", "Tank #123456 shield");

        // --- The new constraints hold.
        long rId = jdbc.queryForObject("select id from " + S + ".users where name = 'Rauf'", Long.class);
        long gId = jdbc.queryForObject("select id from " + S + ".users where name = 'Guest'", Long.class);
        assertThatThrownBy(() -> exec("insert into matches (league_id, season_id, match_no, player1_id, player2_id, winner_id) values ("
                + league + ", " + season + ", 3, " + rId + ", " + rId + ", " + rId + ")"))
                .hasMessageContaining("matches_players_differ");
        assertThatThrownBy(() -> exec("update users set role = 'ADMIN' where id = " + gId))
                .hasMessageContaining("users_admin_has_login");
        assertThatThrownBy(() -> exec("insert into game_accounts (user_id, game_id, external_id) values (" + rId
                + ", 'mlbb', '999:1')")).hasMessageContaining("game_accounts_user_game_key");
    }

    private Flyway flyway(String target) {
        var config = Flyway.configure().dataSource(dataSource).schemas(S).locations("classpath:db/migration");
        if (target != null) config.target(target);
        return config.load();
    }

    private void exec(String sql) {
        jdbc.execute(sql);
    }

    private long id(String sql) {
        return jdbc.queryForObject(sql, Long.class);
    }

    private List<String> names(String sql) {
        return jdbc.queryForList(sql, String.class);
    }
}
