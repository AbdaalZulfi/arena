package com.abdaalrana.arena.games.mlbb.settings;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.support.IntegrationTest;

class LeagueSettingsIntegrationTest extends IntegrationTest {

    private String artStyle(Long leagueId) {
        return bootstrap(leagueId).get("artStyle").asString();
    }

    @Test
    void theAdminPicksHowTheMatchPageShowsTheHeroes() {
        League league = newLeague();
        assertThat(artStyle(league.id())).isEqualTo("ink");
        long before = bootstrap(league.id()).get("core").get("version").asLong();

        String uri = "/v1/mlbb/leagues/" + league.id() + "/settings/art-style";
        assertThat(putJson(uri, Map.of("artStyle", "painting"), league.adminToken())).hasStatusOk();
        assertThat(artStyle(league.id())).isEqualTo("painting");
        // Open apps refresh: the league's version moved.
        assertThat(bootstrap(league.id()).get("core").get("version").asLong()).isGreaterThan(before);

        assertThat(putJson(uri, Map.of("artStyle", "ink"), league.adminToken())).hasStatusOk();
        assertThat(artStyle(league.id())).isEqualTo("ink");
    }

    @Test
    void onlyTheAdminAndOnlyTheTwoStyles() {
        League league = newLeague();
        String uri = "/v1/mlbb/leagues/" + league.id() + "/settings/art-style";
        assertThat(putJson(uri, Map.of("artStyle", "painting"), league.a().token())).hasStatus(403);
        assertThat(putJson(uri, Map.of("artStyle", "painting"), null)).hasStatus(401);
        assertThat(putJson(uri, Map.of("artStyle", "neon"), league.adminToken())).hasStatus(400);
        assertThat(artStyle(league.id())).isEqualTo("ink");
    }
}
