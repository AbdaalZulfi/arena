package com.abdaalrana.arena.releases;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;

/** A new Android app announces itself (PLAN.md 3.10): older apps see Install, phones get a push. */
class AppReleasesIntegrationTest extends IntegrationTest {

    /** APK build 6, the starting point V12 records. */
    private static final String BUILD_6 = "91a089c8be44dc1da1bf79c30aa5bc4f20f098e1";

    private JsonNode check(String runtime, String token) {
        return read(get("/v1/app/android?runtime=" + runtime, token));
    }

    @Test
    void anAnnouncedAppMakesOlderOnesOfferTheUpdateAndTellsAndroidPhones() {
        League league = newLeague();
        pushes.clear();
        assertThat(get("/v1/app/android?runtime=" + BUILD_6, null)).hasStatus(401);
        JsonNode before = check(BUILD_6, league.a().token());
        assertThat(before.get("known").asBoolean()).isTrue();

        String next = "rt-" + UUID.randomUUID();
        assertThat(postJson("/v1/admin/app/android", Map.of("runtimeVersion", next), league.a().token())).hasStatus(403);
        // An app the admin is still trying (not announced) never sees a banner.
        assertThat(check(next, league.a().token()).get("updateAvailable").asBoolean()).isFalse();
        assertThat(check(next, league.a().token()).get("known").asBoolean()).isFalse();

        JsonNode announced = read(postJson("/v1/admin/app/android", Map.of("runtimeVersion", next), league.adminToken()));
        assertThat(announced.get("latestRuntime").asString()).isEqualTo(next);
        assertThat(announced.get("updateAvailable").asBoolean()).isFalse();
        assertThat(check(BUILD_6, league.b().token()).get("updateAvailable").asBoolean()).isTrue();
        assertThat(pushes.to(league.b().userId())).singleElement().satisfies(m -> {
            assertThat(m.heading()).isEqualTo("New Arena app");
            assertThat(m.appOnly()).isTrue();
        });

        assertError(postJson("/v1/admin/app/android", Map.of("runtimeVersion", next), league.adminToken()), 409, "ALREADY_ANNOUNCED");
        assertError(postJson("/v1/admin/app/android", Map.of("runtimeVersion", BUILD_6), league.adminToken()), 409, "ALREADY_ANNOUNCED");
        assertThat(postJson("/v1/admin/app/android", Map.of("runtimeVersion", "bad value!"), league.adminToken())).hasStatus(400);
    }
}
