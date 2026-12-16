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
        assertThat(start(league, league.a(), league.b(), league.a().token())).hasStatusOk();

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
    void leavingTakesDownOnlyYourOwnAndTheOtherPhoneCanTakeOver() {
        League league = newLeague();
        start(league, league.a(), league.b(), league.a().token());
        assertThat(stop(league, league.b().token())).hasStatus(204);
        assertThat(live(league)).hasSize(1);

        Instant started = Instant.parse(live(league).get(0).get("startedAt").asString());
        clock.advance(Duration.ofMinutes(5));
        start(league, league.b(), league.a(), league.b().token());
        assertThat(live(league)).hasSize(1);
        assertThat(live(league).get(0).get("startedById").asLong()).isEqualTo(league.b().userId());
        assertThat(Instant.parse(live(league).get(0).get("startedAt").asString())).isEqualTo(started);

        stop(league, league.a().token());
        assertThat(live(league)).hasSize(1);
        stop(league, league.b().token());
        assertThat(live(league)).isEmpty();
    }

    @Test
    void aPlayerIsInOneMatchAtATime() {
        League league = newLeague();
        start(league, league.a(), league.b(), league.a().token());
        start(league, league.b(), league.c(), league.c().token());
        assertThat(live(league)).hasSize(1);
        assertThat(live(league).get(0).get("player2Id").asLong()).isEqualTo(league.c().userId());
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
    void startsAreChecked() {
        League league = newLeague();
        assertError(start(league, league.a(), league.b(), accessToken(createUser(UserRole.PLAYER))), 403, "NOT_A_MEMBER");
        assertError(start(league, league.a(), league.b(), null), 401, "UNAUTHORIZED");
        assertError(start(league, league.a(), league.a(), league.a().token()), 400, "SAME_PLAYER");
        assertThat(live(league)).isEmpty();
    }
}
