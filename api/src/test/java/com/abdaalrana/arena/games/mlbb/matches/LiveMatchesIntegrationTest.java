package com.abdaalrana.arena.games.mlbb.matches;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.users.UserRole;

/** Playing now: from Start until the match is saved or left. */
class LiveMatchesIntegrationTest extends IntegrationTest {

    private MvcTestResult start(League league, Player p1, Player p2, String token) {
        Map<String, Object> body = matchBody(league, p1, p2, p1);
        return putJson("/v1/mlbb/leagues/" + league.id() + "/matches/live", Map.of("role", body.get("role"),
                "player1Id", p1.userId(), "character1Id", body.get("character1Id"),
                "player2Id", p2.userId(), "character2Id", body.get("character2Id")), token);
    }

    private MvcTestResult stop(League league, String token) {
        return delete("/v1/mlbb/leagues/" + league.id() + "/matches/live", token);
    }

    private JsonNode live(League league) {
        return bootstrap(league.id()).get("live");
    }

    @Test
    void everyoneSeesAStartedMatchUntilItIsSaved() {
        League league = newLeague();
        assertThat(live(league)).isEmpty();
        assertThat(start(league, league.a(), league.b(), league.a().token())).hasStatus(201);

        JsonNode now = live(league); // read as a guest
        assertThat(now).hasSize(1);
        assertThat(now.get(0).get("player1Id").asLong()).isEqualTo(league.a().userId());
        assertThat(now.get(0).get("player2Id").asLong()).isEqualTo(league.b().userId());
        assertThat(now.get(0).get("character1Id").asLong()).isEqualTo(league.hero("Brody"));
        assertThat(now.get(0).get("startedById").asLong()).isEqualTo(league.a().userId());

        // Saved from the other player's phone, sides swapped: it's over all the same.
        assertThat(saveMatch(league, matchBody(league, league.b(), league.a(), league.b()), league.b().token(), UUID.randomUUID()))
                .hasStatus(201);
        assertThat(live(league)).isEmpty();
    }

    @Test
    void aSecondPhoneJoinsTheSameMatchAndItComesDownWhenTheLastOneLeaves() {
        League league = newLeague();
        JsonNode first = read(start(league, league.a(), league.b(), league.a().token()));
        // Someone who isn't on it leaving changes nothing.
        assertThat(stop(league, league.b().token())).hasStatus(204);
        assertThat(live(league)).hasSize(1);

        // The other player starts the same match, sides swapped: the same match, its start time kept.
        Instant started = Instant.parse(live(league).get(0).get("startedAt").asString());
        clock.advance(Duration.ofMinutes(5));
        MvcTestResult second = start(league, league.b(), league.a(), league.b().token());
        assertThat(second).hasStatusOk(); // not a new match
        JsonNode joined = read(second);
        assertThat(joined.get("id").asLong()).isEqualTo(first.get("id").asLong());
        assertThat(live(league)).hasSize(1);
        assertThat(live(league).get(0).get("startedById").asLong()).isEqualTo(league.a().userId());
        assertThat(Instant.parse(live(league).get(0).get("startedAt").asString())).isEqualTo(started);

        // It stays up while one of them still has it open, and comes down when the last one leaves.
        stop(league, league.a().token());
        assertThat(live(league)).hasSize(1);
        stop(league, league.b().token());
        assertThat(live(league)).isEmpty();
    }

    private int events(League league, String kind) {
        return sql.sql("select count(*) from events_log where league_id = :l and kind = :k")
                .param("l", league.id()).param("k", kind).query(Integer.class).single();
    }

    @Test
    void openingAMatchToScoreItKeepsItUpAndSavingItTellsEveryoneItIsOver() {
        League league = newLeague();
        JsonNode match = read(start(league, league.a(), league.b(), league.a().token()));
        // The third player opens it to keep score: nothing changes for anyone, but it's theirs to hold up too.
        JsonNode same = read(putJson(liveUrl(league, match) + "/here", Map.of(), league.c().token()));
        assertThat(same.get("version").asInt()).isEqualTo(match.get("version").asInt());
        assertThat(events(league, "match.live")).isZero();
        stop(league, league.a().token());
        assertThat(live(league)).hasSize(1);
        assertThat(events(league, "match.stopped")).isZero();
        assertError(putJson(liveUrl(league, match) + "/here", Map.of(), accessToken(createUser(UserRole.PLAYER))), 403, "NOT_A_MEMBER");

        // Saved: the match that was up is announced as over, by its id, with the saved match itself.
        saveOk(league, league.b());
        assertThat(live(league)).isEmpty();
        assertThat(events(league, "match.stopped")).isEqualTo(1);
        assertThat(sql.sql("select (payload->>'id')::bigint from events_log where league_id = :l and kind = 'match.stopped'")
                .param("l", league.id()).query(Long.class).single()).isEqualTo(match.get("id").asLong());
        assertError(putJson(liveUrl(league, match) + "/here", Map.of(), league.a().token()), 409, "MATCH_NOT_LIVE");
    }

    private String liveUrl(League league, JsonNode match) {
        return "/v1/mlbb/leagues/" + league.id() + "/matches/live/" + match.get("id").asLong();
    }

    private MvcTestResult kill(League league, JsonNode match, Player of, int delta, String token) {
        return postJson(liveUrl(league, match) + "/kills", Map.of("playerId", of.userId(), "delta", delta), token);
    }

    @Test
    void theScoreIsTheServersAndEveryPhoneCountsOnTheSameMatch() {
        League league = newLeague();
        JsonNode match = read(start(league, league.a(), league.b(), league.a().token()));
        assertThat(match.get("kills1").asInt()).isZero();
        assertThat(match.get("winnerId").isNull()).isTrue();
        int version = match.get("version").asInt();

        // Each phone sends a step, not a total: both count.
        assertThat(kill(league, match, league.a(), 1, league.a().token())).hasStatusOk();
        JsonNode two = read(kill(league, match, league.a(), 1, league.b().token()));
        assertThat(two.get("kills1").asInt()).isEqualTo(2);
        assertThat(two.get("kills2").asInt()).isZero();
        assertThat(two.get("version").asInt()).isGreaterThan(version);
        // One taken back; never under zero, never over the game's most.
        assertThat(read(kill(league, match, league.a(), -1, league.b().token())).get("kills1").asInt()).isEqualTo(1);
        assertThat(read(kill(league, match, league.b(), -1, league.a().token())).get("kills2").asInt()).isZero();
        for (int i = 0; i < 12; i++) kill(league, match, league.b(), 1, league.a().token());
        int most = live(league).get(0).get("kills2").asInt();
        assertThat(most).isBetween(1, 11);
        assertError(kill(league, match, league.c(), 1, league.a().token()), 400, "NOT_IN_MATCH");
        assertError(kill(league, match, league.a(), 0, league.a().token()), 400, "VALIDATION");

        // The winner is marked for everyone, and unmarked; only one of the two can be.
        String winner = liveUrl(league, match) + "/winner";
        assertThat(read(putJson(winner, Map.of("winnerId", league.b().userId()), league.b().token())).get("winnerId").asLong())
                .isEqualTo(league.b().userId());
        assertError(putJson(winner, Map.of("winnerId", league.c().userId()), league.a().token()), 400, "BAD_WINNER");
        assertThat(read(putJson(winner, Map.of(), league.a().token())).get("winnerId").isNull()).isTrue();

        // Anyone reads it, a guest too; a stranger can't change it.
        assertThat(live(league).get(0).get("kills1").asInt()).isEqualTo(1);
        assertError(kill(league, match, league.a(), 1, accessToken(createUser(UserRole.PLAYER))), 403, "NOT_A_MEMBER");
        assertError(kill(league, match, league.a(), 1, null), 401, "UNAUTHORIZED");

        // Starting it again from another phone keeps the score.
        JsonNode again = read(start(league, league.b(), league.a(), league.b().token()));
        assertThat(again.get("kills1").asInt()).isEqualTo(1);
        assertThat(again.get("kills2").asInt()).isEqualTo(most);

        // Saved: it's over, and there's nothing left to count on.
        saveOk(league, league.a());
        assertThat(live(league)).isEmpty();
        assertError(kill(league, match, league.a(), 1, league.a().token()), 409, "MATCH_NOT_LIVE");
    }

    @Test
    void aPlayerIsInOneMatchAtATime() {
        League league = newLeague();
        start(league, league.a(), league.b(), league.a().token());
        JsonNode first = live(league).get(0);
        start(league, league.b(), league.c(), league.c().token());
        assertThat(live(league)).hasSize(1);
        assertThat(live(league).get(0).get("player2Id").asLong()).isEqualTo(league.c().userId());
        // The match it replaced is announced as over, so no screen keeps showing it.
        assertThat(sql.sql("select (payload->>'id')::bigint from events_log where league_id = :l and kind = 'match.stopped'")
                .param("l", league.id()).query(Long.class).list()).containsExactly(first.get("id").asLong());
        // Another pair's save doesn't end it.
        saveOk(league, league.a());
        assertThat(live(league)).hasSize(1);
    }

    @Test
    void aForgottenMatchGoesAwayByItself() {
        League league = newLeague();
        start(league, league.a(), league.b(), league.a().token());
        clock.advance(Duration.ofMinutes(59));
        assertThat(live(league)).hasSize(1);
        clock.advance(Duration.ofMinutes(2));
        assertThat(live(league)).isEmpty();
    }

    @Test
    void aPhoneThatKeptCountWithNoSignalHandsItsScoreOver() {
        League league = newLeague();
        String url = "/v1/mlbb/leagues/" + league.id() + "/matches/live";
        Map<String, Object> body = new java.util.HashMap<>(matchBody(league, league.a(), league.b(), league.a()));
        body.keySet().retainAll(java.util.Set.of("role", "player1Id", "character1Id", "player2Id", "character2Id"));
        body.put("kills1", 2);
        body.put("kills2", 500); // never over the game's most
        body.put("winnerId", league.a().userId());
        JsonNode up = read(putJson(url, body, league.a().token()));
        assertThat(up.get("kills1").asInt()).isEqualTo(2);
        assertThat(up.get("kills2").asInt()).isBetween(1, 11);
        assertThat(up.get("winnerId").asLong()).isEqualTo(league.a().userId());

        // The same list as a guest reads it on its own, without the rest of the league.
        JsonNode list = read(get(url, null));
        assertThat(list).hasSize(1);
        assertThat(list.get(0).get("id").asLong()).isEqualTo(up.get("id").asLong());
        assertThat(list.get(0).get("kills1").asInt()).isEqualTo(2);

        // A match that is already up keeps its own score: the second phone's is dropped.
        body.put("kills1", 0);
        body.put("kills2", 0);
        body.remove("winnerId");
        JsonNode joined = read(putJson(url, body, league.b().token()));
        assertThat(joined.get("kills1").asInt()).isEqualTo(2);
        assertThat(joined.get("winnerId").asLong()).isEqualTo(league.a().userId());

        body.put("winnerId", league.c().userId());
        stop(league, league.a().token());
        stop(league, league.b().token());
        assertError(putJson(url, body, league.a().token()), 400, "BAD_WINNER");
    }

    @Test
    void startsAreChecked() {
        League league = newLeague();
        assertError(start(league, league.a(), league.b(), accessToken(createUser(UserRole.PLAYER))), 403, "NOT_A_MEMBER");
        assertError(start(league, league.a(), league.b(), null), 401, "UNAUTHORIZED");
        assertError(start(league, league.a(), league.a(), league.a().token()), 400, "SAME_PLAYER");
        assertThat(live(league)).isEmpty();
    }
}
