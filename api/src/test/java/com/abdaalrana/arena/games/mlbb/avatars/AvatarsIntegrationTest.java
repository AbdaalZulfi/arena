package com.abdaalrana.arena.games.mlbb.avatars;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;

class AvatarsIntegrationTest extends IntegrationTest {

    private static Map<String, Object> hero(Long id) {
        Map<String, Object> body = new HashMap<>();
        body.put("heroId", id);
        return body;
    }

    private JsonNode faceOf(Long leagueId, Long userId) {
        for (JsonNode a : bootstrap(leagueId).get("avatars")) {
            if (a.get("userId").asLong() == userId) return a;
        }
        return null;
    }

    @Test
    void aPlayerPicksAHeroAsTheirFaceAndEveryoneSeesIt() {
        League league = newLeague();
        long brody = league.hero("Brody");

        MvcTestResult picked = putJson("/v1/mlbb/me/avatar", hero(brody), league.a().token());
        assertThat(picked).hasStatusOk();
        assertThat(read(picked).get("heroId").asLong()).isEqualTo(brody);

        // In the league's bootstrap, read as a guest.
        assertThat(faceOf(league.id(), league.a().userId()).get("heroId").asLong()).isEqualTo(brody);
        assertThat(faceOf(league.id(), league.b().userId())).isNull();

        // Changing it replaces it.
        long layla = league.hero("Layla");
        assertThat(putJson("/v1/mlbb/me/avatar", hero(layla), league.a().token())).hasStatusOk();
        assertThat(faceOf(league.id(), league.a().userId()).get("heroId").asLong()).isEqualTo(layla);
    }

    @Test
    void clearingGoesBackToAutomatic() {
        League league = newLeague();
        assertThat(putJson("/v1/mlbb/me/avatar", hero(league.hero("Brody")), league.a().token())).hasStatusOk();
        MvcTestResult cleared = putJson("/v1/mlbb/me/avatar", hero(null), league.a().token());
        assertThat(cleared).hasStatusOk();
        assertThat(read(cleared).get("heroId").isNull()).isTrue();
        assertThat(faceOf(league.id(), league.a().userId())).isNull();
        // Clearing again is fine.
        assertThat(putJson("/v1/mlbb/me/avatar", hero(null), league.a().token())).hasStatusOk();
    }

    @Test
    void onlyARealHeroAndOnlySignedIn() {
        League league = newLeague();
        assertError(putJson("/v1/mlbb/me/avatar", hero(999_999L), league.a().token()), 404, "NOT_FOUND");
        assertThat(putJson("/v1/mlbb/me/avatar", hero(league.hero("Brody")), null)).hasStatus(401);
    }

    @Test
    void pickingAFaceChangesTheLeagueVersion() {
        League league = newLeague();
        long before = bootstrap(league.id()).get("core").get("version").asLong();
        assertThat(putJson("/v1/mlbb/me/avatar", hero(league.hero("Brody")), league.a().token())).hasStatusOk();
        assertThat(bootstrap(league.id()).get("core").get("version").asLong()).isGreaterThan(before);
    }
}
