package com.abdaalrana.arena.leagues;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.games.mlbb.seed.SeedService;
import com.abdaalrana.arena.support.IntegrationTest;

class SeedAndReadIntegrationTest extends IntegrationTest {

    @Autowired
    private LeagueRepository leagues;

    private Long leagueId;

    @BeforeEach
    void seeded() {
        seed.run(); // idempotent: the first test imports, the rest find everything in place
        leagueId = leagues.findByGameIdAndName("mlbb", "Seven Sins").orElseThrow().getId();
    }

    @Test
    void seedIsIdempotent() {
        assertThat(seed.run()).isEqualTo(new SeedService.Report(0, 0, false, 0));
        // 133 seeded heroes (other tests may add more; the seed never duplicates or deletes).
        assertThat(characters.findByGameIdOrderByNameAsc("mlbb")).hasSizeGreaterThanOrEqualTo(133)
                .filteredOn(h -> h.getName().equals("Brody")).hasSize(1);
        // The bootstrap admin is the seeded player Abdaal: reused by name, not duplicated.
        assertThat(users.findByName("Abdaal").orElseThrow().getUsername()).isEqualTo(BOOTSTRAP_ADMIN);
    }

    @Test
    void guestsCanReadTheWholeLeague() {
        assertThat(get("/v1/leagues", null)).hasStatusOk();

        JsonNode boot = bootstrap(leagueId);
        assertThat(boot.get("core").get("league").get("name").asString()).isEqualTo("Seven Sins");
        assertThat(boot.get("core").get("game").get("definition").get("shortName").asString()).isEqualTo("MLBB");
        assertThat(boot.get("core").get("season").get("name").asString()).isEqualTo("Season 1");
        assertThat(boot.get("core").get("season").get("current").asBoolean()).isTrue();
        assertThat(names(boot.get("core").get("members"), "name")).containsExactly("Abdaal", "Rauf", "Arsalan");
        assertThat(names(boot.get("roles"), "name"))
                .containsExactly("Fighter", "Tank", "Assassin", "Mage", "Marksman", "Support");
        assertThat(boot.get("heroes").size()).isGreaterThanOrEqualTo(133);
        assertThat(boot.get("matches")).hasSize(46);
    }

    @Test
    void importedMatchesKeepNumbersBattleIdsAndRecordedWinners() {
        JsonNode boot = bootstrap(leagueId);
        Map<Long, String> playerName = new HashMap<>();
        boot.get("core").get("members").forEach(m -> playerName.put(m.get("userId").asLong(), m.get("name").asString()));

        List<JsonNode> list = new ArrayList<>();
        boot.get("matches").forEach(list::add);
        assertThat(list.get(0).get("matchNo").asInt()).isEqualTo(1);
        assertThat(list.get(45).get("matchNo").asInt()).isEqualTo(46);
        assertThat(list.get(44).get("externalRef").asString()).isEqualTo("495691682190375505");
        assertThat(list.get(0).get("externalRef").isNull()).isTrue();
        assertThat(list.get(0).get("source").asString()).isEqualTo("seed");

        // Match 30 was 0-0 and Arsalan is the recorded winner.
        JsonNode m30 = list.get(29);
        assertThat(m30.get("score1").asInt()).isZero();
        assertThat(m30.get("score2").asInt()).isZero();
        assertThat(playerName.get(m30.get("winnerId").asLong())).isEqualTo("Arsalan");

        // End to end against the reference table: Rauf 21, Arsalan 14, Abdaal 11 wins.
        Map<String, Integer> wins = new HashMap<>();
        list.forEach(m -> wins.merge(playerName.get(m.get("winnerId").asLong()), 1, Integer::sum));
        assertThat(wins).containsEntry("Rauf", 21).containsEntry("Arsalan", 14).containsEntry("Abdaal", 11);
    }

    @Test
    void bootstrapAnswers304WhenNothingChanged() {
        long version = bootstrap(leagueId).get("core").get("version").asLong();
        MvcTestResult unchanged = get("/v1/mlbb/leagues/" + leagueId + "/bootstrap?since=" + version, null);
        assertThat(unchanged).hasStatus(304);
        assertThat(get("/v1/mlbb/leagues/" + leagueId + "/bootstrap?since=" + (version + 1), null)).hasStatusOk();
    }

    @Test
    void seasonsAndSeasonMatches() {
        JsonNode seasons = read(get("/v1/leagues/" + leagueId + "/seasons", null));
        assertThat(seasons).hasSize(1);
        long seasonId = seasons.get(0).get("id").asLong();
        assertThat(read(get("/v1/mlbb/leagues/" + leagueId + "/seasons/" + seasonId + "/matches", null))).hasSize(46);
        assertError(get("/v1/mlbb/leagues/" + leagueId + "/seasons/999999/matches", null), 404, "NOT_FOUND");
    }

    @Test
    void unknownLeagueIs404() {
        assertError(get("/v1/mlbb/leagues/999999/bootstrap", null), 404, "NOT_FOUND");
    }

    @Test
    void playersArePublicAndNeverExposeLogins() {
        MvcTestResult result = get("/v1/players", null);
        assertThat(result).hasStatusOk();
        String raw = read(result).toString();
        assertThat(raw).contains("Rauf").doesNotContain("session").doesNotContain("password")
                .doesNotContain("username").doesNotContain(BOOTSTRAP_ADMIN + "\"");
    }

    private static List<String> names(JsonNode array, String field) {
        List<String> out = new ArrayList<>();
        array.forEach(n -> out.add(n.get(field).asString()));
        return out;
    }
}
