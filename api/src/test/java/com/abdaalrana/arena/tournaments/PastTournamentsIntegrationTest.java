package com.abdaalrana.arena.tournaments;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;

/** Past tournaments a page at a time: nothing missing, nothing twice, the latest to end first. */
class PastTournamentsIntegrationTest extends IntegrationTest {

    private static final Instant START = Instant.parse("2026-06-01T12:00:00Z");

    /** One more called off in this league, ended this many hours after START; no hours: it never got an end. */
    private long past(League league, long like, Integer hours) {
        return sql.sql("""
                insert into tournaments (league_id, season_id, title_id, format, status, created_by, created_at, ended_at)
                select league_id, season_id, title_id, 'climb', 'cancelled', created_by, :at, :ended from tournaments where id = :like
                returning id""").param("like", like).param("at", Timestamp.from(START))
                .param("ended", hours == null ? null : Timestamp.from(START.plusSeconds(hours * 3600L)), java.sql.Types.TIMESTAMP)
                .query(Long.class).single();
    }

    private JsonNode page(League league, String query) {
        return read(get("/v1/leagues/" + league.id() + "/tournaments/past" + query, null));
    }

    private static List<Long> ids(JsonNode page) {
        List<Long> out = new ArrayList<>();
        page.get("items").forEach(t -> out.add(t.get("id").asLong()));
        return out;
    }

    @Test
    void aPageAtATimeUntilThereIsNoMore() {
        League league = newLeague();
        long open = announceTournament(league, null);
        long first = past(league, open, 5);
        long late = past(league, open, 9); // Made before the next two, over after them.
        long tie = past(league, open, 7);
        long tied = past(league, open, 7);
        long endless = past(league, open, null);

        List<Long> all = List.of(late, tied, tie, first, endless);
        assertThat(ids(page(league, ""))).isEqualTo(all).doesNotContain(open);
        assertThat(page(league, "").path("next").isNumber()).isFalse();

        List<Long> seen = new ArrayList<>();
        String query = "?limit=2";
        for (int pages = 1; ; pages++) {
            JsonNode page = page(league, query);
            seen.addAll(ids(page));
            if (!page.path("next").isNumber()) {
                assertThat(pages).isEqualTo(3);
                break;
            }
            assertThat(ids(page)).hasSize(2);
            query = "?limit=2&before=" + page.get("next").asLong();
        }
        assertThat(seen).isEqualTo(all);
        // Exactly as many as asked for: no empty page after it.
        assertThat(page(league, "?limit=5").path("next").isNumber()).isFalse();
        assertThat(ids(page(league, "?limit=0"))).hasSize(1);
    }

    @Test
    void aLeagueOnlySeesItsOwn() {
        League one = newLeague(), two = newLeague();
        long theirs = past(two, announceTournament(two, null), 5);
        past(one, announceTournament(one, null), 3);
        assertThat(ids(page(one, ""))).doesNotContain(theirs);
        assertThat(ids(page(one, "?before=" + theirs))).isEmpty();
    }
}
