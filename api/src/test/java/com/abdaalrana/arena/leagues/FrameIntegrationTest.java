package com.abdaalrana.arena.leagues;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.support.IntegrationTest;

import tools.jackson.databind.JsonNode;

class FrameIntegrationTest extends IntegrationTest {

    private JsonNode frame(League league, Player p) {
        for (JsonNode m : read(get("/v1/leagues/" + league.id(), null)).get("members")) {
            if (m.get("userId").asLong() == p.userId()) return m.get("frame");
        }
        throw new IllegalStateException("no member");
    }

    /** Announce, enter b and c, start, crown the champion; returns the title id. */
    private long win(League league, Player champion) {
        long t = announceTournament(league, null);
        String base = "/v1/leagues/" + league.id() + "/tournaments/" + t;
        for (Player p : new Player[] {league.b(), league.c()}) postJson(base + "/join", Map.of(), p.token());
        assertThat(postJson(base + "/start", Map.of(), league.adminToken())).hasStatusOk();
        assertThat(postJson(base + "/crown", Map.of("championId", champion.userId()), league.adminToken())).hasStatusOk();
        return sql.sql("select title_id from tournaments where id = :id").param("id", t).query(Long.class).single();
    }

    @Test
    void framesFollowWhatYouHoldAndWhatYouChooseToWear() {
        League league = newLeague();
        assertThat(frame(league, league.b()).isNull()).isTrue();

        // A title won shows by itself, in its frame.
        long first = win(league, league.b());
        JsonNode f = frame(league, league.b());
        assertThat(f.get("label").asString()).isNotBlank();
        assertThat(f.get("colour").asString()).isIn("steel", "amethyst", "ruby", "emerald", "sapphire");

        // Last season's champion wears gold, automatically.
        sql.sql("""
                insert into seasons (league_id, name, is_current, started_at, ended_at, champion_user_id)
                values (:l, 'Season 0', false, :s, :e, :u)""")
                .param("l", league.id()).param("s", Timestamp.from(clock.instant().minusSeconds(86_400 * 40)))
                .param("e", Timestamp.from(clock.instant().minusSeconds(86_400 * 10))).param("u", league.b().userId()).update();
        assertThat(frame(league, league.b()).get("colour").asString()).isEqualTo("gold");
        assertThat(frame(league, league.b()).get("label").asString()).isEqualTo("Season 0 champion");

        // Choose to wear the title instead; a title you don't hold, or gold you didn't win, is refused.
        String wears = "/v1/leagues/" + league.id() + "/me/wears";
        assertThat(putJson(wears, Map.of("wears", "title", "titleId", first), league.b().token())).hasStatusOk();
        assertThat(frame(league, league.b()).get("colour").asString()).isNotEqualTo("gold");
        assertError(putJson(wears, Map.of("wears", "title", "titleId", first), league.c().token()), 400, "NOT_YOURS");
        assertError(putJson(wears, Map.of("wears", "champion"), league.c().token()), 400, "NOT_YOURS");

        // Lose the worn title (it comes back after three new titles): the frame falls back to automatic, gold.
        assertThat(win(league, league.b())).isNotEqualTo(first);
        assertThat(win(league, league.b())).isNotEqualTo(first);
        long fight = win(league, league.c());
        assertThat(fight).isEqualTo(first);
        assertThat(frame(league, league.b()).get("colour").asString()).isEqualTo("gold");
        assertThat(frame(league, league.c()).get("label").asString()).isEqualTo(f.get("label").asString());
    }
}
