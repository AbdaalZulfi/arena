package com.abdaalrana.arena.games.mlbb.guide;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.Duration;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.games.mlbb.guide.GameTextSource.Kind;
import com.abdaalrana.arena.games.mlbb.guide.GameTextSource.SourceText;
import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.users.UserRole;

/** The game's own words for items, battle spells and talents (owner 2026-12-27): stored by a refresh, served with the guide. */
@Transactional
class GameTextsIntegrationTest extends IntegrationTest {

    @Autowired
    GameTextRefresh refresh;

    private static final SourceText STAFF = new SourceText(Kind.ITEM, 2001, "Golden Staff",
            List.of("+55 Extra Physical Attack", "+15% Extra Attack Speed"), "Swift: crit chance becomes attack speed.");
    private static final SourceText CLAWS = new SourceText(Kind.ITEM, 2002, "Haas' Claws", List.of("+20% Lifesteal"), "Frenzy.");
    private static final SourceText SHIELD = new SourceText(Kind.SPELL, 20060, "Aegis", List.of(), "Gain a shield for 5s.");
    private static final SourceText MASTER = new SourceText(Kind.TALENT, 61010, "Weapons Master", List.of(), "Attack from items is 5% bigger.");
    private static final SourceText ALL = new SourceText(Kind.EMBLEM, 20001, "All", List.of("+275 Extra Max HP", "+22 Adaptive Attack"), "");

    private JsonNode thing(JsonNode guide, String key) {
        for (JsonNode t : guide.get("things")) if (key.equals(t.get("key").asString())) return t;
        throw new AssertionError("No " + key);
    }

    private Timestamp storedAt(long id) {
        return sql.sql("select updated_at from mlbb_game_texts where external_id = :i").param("i", id).query(Timestamp.class).single();
    }

    @Test
    void theGuideCarriesTheGamesWordsOnceTheyAreFetched() {
        String token = accessToken(createUser(UserRole.PLAYER));
        sql.sql("delete from mlbb_game_texts").update();
        assertThat(refresh.available()).isFalse(); // no source configured in tests: nothing reaches out by itself

        MvcTestResult before = get("/v1/mlbb/guide", token);
        JsonNode guide = read(before);
        assertThat(guide.get("spells")).isEmpty();
        JsonNode none = thing(guide, "golden-staff").get("game");
        assertThat(none == null || none.isNull()).isTrue();
        String etag = before.getResponse().getHeader("ETag");

        assertThat(refresh.run(() -> List.of(STAFF, CLAWS, SHIELD, MASTER, ALL))).isEqualTo(5);
        assertThat(sql.sql("select count(*) from events_log where kind = 'mlbb.guide.updated'").query(Long.class).single()).isEqualTo(1);

        MvcTestResult after = get("/v1/mlbb/guide", token);
        assertThat(after.getResponse().getHeader("ETag")).isNotEqualTo(etag);
        guide = read(after);
        JsonNode staff = thing(guide, "golden-staff").get("game");
        assertThat(staff.get("stats")).hasSize(2);
        assertThat(staff.get("stats").get(1).asString()).isEqualTo("+15% Extra Attack Speed");
        assertThat(staff.get("text").asString()).startsWith("Swift");
        // Found by name whatever the punctuation, and a talent by its own kind.
        assertThat(thing(guide, "haas-claws").get("game").get("stats").get(0).asString()).isEqualTo("+20% Lifesteal");
        assertThat(thing(guide, "weapon-master").get("game").get("text").asString()).contains("5%");
        // The game's "All" is the emblem set we, and its own menus, call Common; one it hasn't listed has nothing.
        assertThat(thing(guide, "common").get("game").get("stats").get(1).asString()).isEqualTo("+22 Adaptive Attack");
        JsonNode tank = thing(guide, "tank").get("game");
        assertThat(tank == null || tank.isNull()).isTrue();
        assertThat(guide.get("spells")).hasSize(1);
        assertThat(guide.get("spells").get(0).get("name").asString()).isEqualTo("Aegis");
        assertThat(guide.get("spells").get(0).get("text").asString()).contains("shield");
    }

    @Test
    void onlyWhatChangedIsWrittenAndWhatTheGameDroppedGoes() {
        sql.sql("delete from mlbb_game_texts").update();
        refresh.run(() -> List.of(STAFF, CLAWS, SHIELD, MASTER));
        Timestamp first = storedAt(2001);

        clock.advance(Duration.ofDays(7));
        assertThat(refresh.run(() -> List.of(STAFF, CLAWS, SHIELD, MASTER))).isZero();
        assertThat(storedAt(2001)).isEqualTo(first);
        assertThat(sql.sql("select count(*) from events_log where kind = 'mlbb.guide.updated'").query(Long.class).single()).isEqualTo(1);

        // One item's numbers change, another is gone from the game; a kind the list lacks keeps what it had.
        SourceText stronger = new SourceText(Kind.ITEM, 2001, "Golden Staff", List.of("+60 Extra Physical Attack"), STAFF.text());
        assertThat(refresh.run(() -> List.of(stronger, MASTER))).isEqualTo(2);
        assertThat(storedAt(2001)).isAfter(first);
        assertThat(sql.sql("select stats from mlbb_game_texts where external_id = 2001").query(String.class).single()).isEqualTo("+60 Extra Physical Attack");
        assertThat(sql.sql("select count(*) from mlbb_game_texts where external_id = 2002").query(Long.class).single()).isZero();
        assertThat(sql.sql("select count(*) from mlbb_game_texts where kind = 'SPELL'").query(Long.class).single()).isEqualTo(1);
    }
}
