package com.abdaalrana.arena.tags;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Collections;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.support.IntegrationTest;

import tools.jackson.databind.JsonNode;

class TagsIntegrationTest extends IntegrationTest {

    private JsonNode worn(League league, Player p) {
        for (JsonNode m : read(get("/v1/leagues/" + league.id(), null)).get("members")) {
            if (m.get("userId").asLong() == p.userId()) return m.get("tag");
        }
        throw new IllegalStateException("no member");
    }

    @Test
    void earnedByPlayingAndWornAfterTheName() {
        League league = newLeague();
        assertThat(worn(league, league.b()).isNull()).isTrue();
        String tags = "/v1/leagues/" + league.id() + "/tags", wear = "/v1/leagues/" + league.id() + "/me/tag";
        assertError(putJson(wear, Map.of("key", "victor"), league.b().token()), 400, "NOT_YOURS");

        long t = announceTournament(league, null);
        String base = "/v1/leagues/" + league.id() + "/tournaments/" + t;
        for (Player p : new Player[] {league.b(), league.c()}) postJson(base + "/join", Map.of(), p.token());
        assertThat(postJson(base + "/start", Map.of(), league.adminToken())).hasStatusOk();
        assertThat(postJson(base + "/crown", Map.of("championId", league.b().userId()), league.adminToken())).hasStatusOk();

        // The hardest one shows by itself; the other player has none.
        assertThat(worn(league, league.b()).get("key").asString()).isEqualTo("victor");
        assertThat(worn(league, league.c()).isNull()).isTrue();
        JsonNode all = read(get(tags, null));
        assertThat(all.get(0).get("rarity").asString()).isEqualTo("mythic");
        for (JsonNode tag : all) {
            if (!tag.get("key").asString().equals("victor")) continue;
            for (JsonNode b : tag.get("bests")) assertThat(b.get("best").asInt()).isEqualTo(b.get("userId").asLong() == league.b().userId() ? 1 : 0);
        }

        // Off, and on again.
        assertThat(putJson(wear, Collections.singletonMap("key", null), league.b().token())).hasStatusOk();
        assertThat(worn(league, league.b()).isNull()).isTrue();
        assertThat(putJson(wear, Map.of("key", "victor"), league.b().token())).hasStatusOk();
        assertThat(worn(league, league.b()).get("name").asString()).isEqualTo("Victor");
    }
}
