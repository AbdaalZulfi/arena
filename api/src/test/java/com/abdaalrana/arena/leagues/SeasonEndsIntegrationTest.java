package com.abdaalrana.arena.leagues;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

import com.abdaalrana.arena.games.GameDefinition.SeasonCycle;
import com.abdaalrana.arena.support.IntegrationTest;

import tools.jackson.databind.JsonNode;

/** Seasons that end by themselves (PLAN.md 3.6). */
class SeasonEndsIntegrationTest extends IntegrationTest {

    @Autowired
    private SeasonEnds ends;

    @Autowired
    private JdbcClient jdbc;

    private JsonNode season(League league) {
        return bootstrap(league.id()).get("core").get("season");
    }

    private void endIn(League league, Duration d) {
        jdbc.sql("update seasons set ends_at = :at where league_id = :l and is_current")
                .param("at", Timestamp.from(clock.instant().plus(d))).param("l", league.id()).update();
    }

    private static String uri(League league) {
        return "/v1/leagues/" + league.id() + "/seasons/current/end";
    }

    @Test
    void aSeasonThatIsOverClosesAndTheNextOneStarts() {
        League league = newLeague();
        saveOk(league, league.a());
        saveOk(league, league.a());
        long old = season(league).get("id").asLong();
        endIn(league, Duration.ofDays(3));
        assertThat(ends.due()).doesNotContain(league.id());

        clock.advance(Duration.ofDays(1).plusMinutes(5));
        pushes.clear();
        assertThat(ends.due()).contains(league.id());
        assertThat(ends.check(league.id())).isFalse();
        assertThat(pushes.to(league.a().userId())).extracting("heading").containsExactly("Season 1 ends in 2 days");
        ends.check(league.id()); // once only
        assertThat(pushes.to(league.a().userId())).hasSize(1);

        clock.advance(Duration.ofDays(2));
        pushes.clear();
        assertThat(ends.check(league.id())).isTrue();
        assertThat(season(league).get("name").asString()).isEqualTo("Season 2");
        assertThat(Instant.parse(season(league).get("endsAt").asString())).isAfter(clock.instant().plus(Duration.ofDays(20)));
        assertThat(pushes.to(league.b().userId())).extracting("heading").containsExactly("Season 1 is over");
        assertThat(ends.check(league.id())).isFalse();

        // The new one starts empty, at match 1; the old one keeps its matches.
        assertThat(bootstrap(league.id()).get("matches")).isEmpty();
        assertThat(bootstrap(league.id()).get("core").get("seasons").get(1).get("endedAt").isNull()).isFalse();
        assertThat(bootstrap(league.id()).get("core").get("seasons").get(1).get("championUserId").asLong()).isEqualTo(league.a().userId());
        assertThat(season(league).get("championUserId").isNull()).isTrue();
        assertThat(saveOk(league, league.a()).get("matchNo").asInt()).isEqualTo(1);
        assertThat(read(get("/v1/mlbb/leagues/" + league.id() + "/seasons/" + old + "/matches", null))).hasSize(2);
    }

    @Test
    void aLiveTournamentHoldsTheSeasonOpen() {
        League league = newLeague();
        saveOk(league, league.a());
        endIn(league, Duration.ofHours(1));
        long season = season(league).get("id").asLong();
        Long title = jdbc.sql("select min(id) from titles").query(Long.class).single();
        Long t = jdbc.sql("""
                insert into tournaments (league_id, season_id, title_id, format, status, join_by, created_at, created_by)
                values (:l, :s, :t, 'climb', 'live', now(), now(), :u) returning id""")
                .param("l", league.id()).param("s", season).param("t", title).param("u", league.a().userId()).query(Long.class).single();
        clock.advance(Duration.ofHours(2));
        assertThat(ends.check(league.id())).isFalse();
        jdbc.sql("update tournaments set status = 'cancelled', ended_at = now() where id = :t").param("t", t).update();
        assertThat(ends.check(league.id())).isTrue();
    }

    @Test
    void aSeasonNobodyPlayedRunsOn() {
        League league = newLeague();
        endIn(league, Duration.ofHours(1));
        clock.advance(Duration.ofHours(2));
        pushes.clear();
        assertThat(ends.check(league.id())).isFalse();
        assertThat(season(league).get("name").asString()).isEqualTo("Season 1");
        assertThat(Instant.parse(season(league).get("endsAt").asString())).isAfter(clock.instant());
        assertThat(pushes.to(league.a().userId())).isEmpty();
    }

    @Test
    void theAdminCorrectsTheEndButCantCloseASeason() {
        League league = newLeague();
        assertThat(season(league).get("endsAt").isNull()).isFalse(); // a new league follows its game
        String good = clock.instant().plus(Duration.ofDays(20)).truncatedTo(ChronoUnit.SECONDS).toString();
        assertError(putJson(uri(league), Map.of("endsAt", good), league.a().token()), 403, "FORBIDDEN");
        for (Duration bad : List.of(Duration.ofMinutes(1), Duration.ofDays(400))) {
            assertError(putJson(uri(league), Map.of("endsAt", clock.instant().plus(bad).toString()), league.adminToken()), 400,
                    "BAD_SEASON_END");
        }
        assertThat(putJson(uri(league), Map.of("endsAt", good), league.adminToken())).hasStatusOk();
        assertThat(season(league).get("endsAt").asString()).isEqualTo(good);
        assertThat(postJson("/v1/leagues/" + league.id() + "/seasons/close", Map.of("confirm", "CLOSE", "newName", "Season 2"),
                league.adminToken()).getResponse().getStatus()).isEqualTo(404);
    }

    @Test
    void theCycleNeverMakesATinySeason() {
        // Two of ours to each of Mobile Legends' 13 weeks.
        SeasonCycle mlbb = new SeasonCycle(Instant.parse("2026-12-16T08:00:00Z"), 91, 2);
        assertThat(mlbb.endAfter(Instant.parse("2026-12-17T20:00:00Z"))).isEqualTo("2027-01-31T08:00:00Z");
        assertThat(mlbb.endAfter(Instant.parse("2027-01-31T08:00:00Z"))).isEqualTo("2027-03-17T08:00:00Z");
        assertThat(mlbb.endAfter(Instant.parse("2027-03-14T08:00:00Z"))).isEqualTo("2027-05-02T08:00:00Z");
        assertThat(mlbb.endAfter(Instant.parse("2027-03-17T08:00:00Z"))).isEqualTo("2027-05-02T08:00:00Z");
    }

    @Test
    void theNextNameCountsUpAndSkipsTakenOnes() {
        assertThat(SeasonEnds.nextName("Season 1", List.of("Season 1"))).isEqualTo("Season 2");
        assertThat(SeasonEnds.nextName("Season 1", List.of("Season 1", "season 2"))).isEqualTo("Season 3");
        assertThat(SeasonEnds.nextName("Winter", List.of("Winter"))).isEqualTo("Season 2");
    }
}
