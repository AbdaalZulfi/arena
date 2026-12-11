package com.abdaalrana.arena.leagues;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;

class LeagueAdminIntegrationTest extends IntegrationTest {

    @Test
    void aNewLeagueGetsTheGameDefaultRolesAndSeasonOne() {
        League league = newLeague();
        JsonNode boot = read(get("/v1/leagues/" + league.id() + "/bootstrap", null));
        assertThat(names(boot.get("roles"))).containsExactly("Fighter", "Tank", "Assassin", "Mage", "Marksman", "Support");
        assertThat(boot.get("roles").get(0).get("color").asString()).isEqualTo("#E4574A");
        assertThat(boot.get("season").get("name").asString()).isEqualTo("Season 1");
        assertThat(boot.get("members")).hasSize(3);

        assertError(postJson("/v1/leagues", Map.of("gameId", "mlbb", "name", "Nope"), league.a().token()), 403, "FORBIDDEN");
        assertError(postJson("/v1/leagues", Map.of("gameId", "chess", "name", "Nope"), league.adminToken()), 400, "UNKNOWN_GAME");
    }

    @Test
    void replacingPlayersAddsReordersAndDeactivatesWithoutDeleting() {
        League league = newLeague();
        saveOk(league, league.a()); // a and b have a match
        String uri = "/v1/leagues/" + league.id() + "/members";
        String newcomer = unique("Newcomer ");
        String bName = people.findById(league.b().personId()).orElseThrow().getName();
        List<Map<String, Object>> list = List.of(
                Map.of("personId", league.b().personId(), "name", bName, "sortOrder", 0, "active", true),
                Map.of("name", newcomer, "sortOrder", 1, "active", true));
        MvcTestResult result = putJson(uri, list, league.adminToken());
        assertThat(result).hasStatusOk();

        JsonNode boot = read(get("/v1/leagues/" + league.id() + "/bootstrap", null));
        Map<String, Boolean> active = new HashMap<>();
        boot.get("members").forEach(m -> active.put(m.get("name").asString(), m.get("active").asBoolean()));
        assertThat(active).containsEntry(bName, true).containsEntry(newcomer, true);
        assertThat(active.values().stream().filter(v -> !v).count()).isEqualTo(2); // a and c kept, inactive
        assertThat(boot.get("members").get(0).get("name").asString()).isEqualTo(bName);
        assertThat(boot.get("matches")).hasSize(1); // a's old match still counts

        assertError(putJson(uri, List.of(Map.of("name", "Dup", "sortOrder", 0, "active", true),
                Map.of("name", "dup", "sortOrder", 1, "active", true)), league.adminToken()), 400, "DUPLICATE_PLAYER");
        assertError(putJson(uri, List.of(Map.of("name", "Bad<name>", "sortOrder", 0, "active", true)),
                league.adminToken()), 400, "VALIDATION");
        assertError(putJson(uri, list, league.a().token()), 403, "FORBIDDEN");
    }

    @Test
    void renamingARoleRenamesItOnPastMatches() {
        League league = newLeague();
        saveOk(league, league.a()); // a Fighter round
        String uri = "/v1/leagues/" + league.id() + "/roles";
        List<Map<String, Object>> roles = new ArrayList<>();
        JsonNode current = read(get("/v1/leagues/" + league.id() + "/bootstrap", null)).get("roles");
        for (JsonNode r : current) {
            Map<String, Object> row = new HashMap<>();
            row.put("id", r.get("id").asLong());
            row.put("name", r.get("name").asString().equals("Fighter") ? "Brawler" : r.get("name").asString());
            row.put("sortOrder", r.get("sortOrder").asInt());
            row.put("active", !r.get("name").asString().equals("Support"));
            row.put("color", r.get("color").asString());
            row.put("icon", r.get("icon").asString());
            roles.add(row);
        }
        roles.add(Map.of("name", "Roamer", "sortOrder", 9, "active", true));
        assertThat(putJson(uri, roles, league.adminToken())).hasStatusOk();

        JsonNode boot = read(get("/v1/leagues/" + league.id() + "/bootstrap", null));
        assertThat(boot.get("matches").get(0).get("role").asString()).isEqualTo("Brawler");
        Map<String, Boolean> active = new HashMap<>();
        boot.get("roles").forEach(r -> active.put(r.get("name").asString(), r.get("active").asBoolean()));
        assertThat(active).containsEntry("Brawler", true).containsEntry("Support", false).containsEntry("Roamer", true)
                .doesNotContainKey("Fighter");

        // An inactive role can't be drawn for a new match.
        Map<String, Object> body = matchBody(league, league.a(), league.b(), league.a());
        body.put("role", "Support");
        assertError(saveMatch(league, body, league.a().token(), java.util.UUID.randomUUID()), 400, "UNKNOWN_ROLE");

        assertError(putJson(uri, List.of(Map.of("name", "X", "sortOrder", 0, "active", true, "color", "red")),
                league.adminToken()), 400, "VALIDATION");
    }

    @Test
    void closingASeasonStartsANewOneAtMatchOneAndKeepsTheOld() {
        League league = newLeague();
        saveOk(league, league.a());
        saveOk(league, league.a());
        String uri = "/v1/leagues/" + league.id() + "/seasons/close";

        assertError(postJson(uri, Map.of("confirm", "close", "newName", "Season 2"), league.adminToken()), 400,
                "CONFIRM_REQUIRED");
        assertError(postJson(uri, Map.of("confirm", "CLOSE", "newName", "season 1"), league.adminToken()), 409,
                "SEASON_EXISTS");
        assertError(postJson(uri, Map.of("confirm", "CLOSE", "newName", "Season <2>"), league.adminToken()), 400,
                "BAD_SEASON_NAME");
        assertError(postJson(uri, Map.of("confirm", "CLOSE", "newName", "Season 2"), league.a().token()), 403,
                "FORBIDDEN");

        MvcTestResult closed = postJson(uri, Map.of("confirm", "CLOSE", "newName", "Season 2"), league.adminToken());
        assertThat(closed).hasStatusOk();
        long oldSeason = read(closed).get("closedSeasonId").asLong();

        JsonNode boot = read(get("/v1/leagues/" + league.id() + "/bootstrap", null));
        assertThat(boot.get("season").get("name").asString()).isEqualTo("Season 2");
        assertThat(boot.get("matches")).isEmpty();
        assertThat(boot.get("seasons")).hasSize(2);
        assertThat(saveOk(league, league.a()).get("matchNo").asInt()).isEqualTo(1);
        assertThat(read(get("/v1/leagues/" + league.id() + "/seasons/" + oldSeason + "/matches", null))).hasSize(2);
        assertThat(boot.get("seasons").get(1).get("endedAt").isNull()).isFalse();
    }

    @Test
    void theAdminAddsAndEditsHeroes() {
        League league = newLeague();
        String name = unique("Hero");
        MvcTestResult created = postJson("/v1/characters", Map.of("gameId", "mlbb", "name", name, "primaryRole", "Mage"),
                league.adminToken());
        assertThat(created).hasStatus(201);
        long id = read(created).get("id").asLong();
        assertError(postJson("/v1/characters", Map.of("gameId", "mlbb", "name", name, "primaryRole", "Mage"),
                league.adminToken()), 409, "CHARACTER_EXISTS");
        assertError(postJson("/v1/characters", Map.of("gameId", "mlbb", "name", unique("H"), "primaryRole", "Mage"),
                league.a().token()), 403, "FORBIDDEN");

        assertThat(patchJson("/v1/characters/" + id, Map.of("primaryRole", "Support", "active", false),
                league.adminToken())).hasStatusOk();
        // An inactive hero can't be picked for a new match.
        Map<String, Object> body = matchBody(league, league.a(), league.b(), league.a());
        body.put("character1Id", id);
        assertError(saveMatch(league, body, league.a().token(), java.util.UUID.randomUUID()), 400, "UNKNOWN_HERO");
    }

    private static List<String> names(JsonNode array) {
        List<String> out = new ArrayList<>();
        array.forEach(n -> out.add(n.get("name").asString()));
        return out;
    }
}
