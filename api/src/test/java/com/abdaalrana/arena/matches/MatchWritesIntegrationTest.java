package com.abdaalrana.arena.matches;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.users.UserRole;

class MatchWritesIntegrationTest extends IntegrationTest {

    @Test
    void aPlayerSavesMatchesNumberedInSaveOrder() {
        League league = newLeague();
        JsonNode first = saveOk(league, league.a());
        JsonNode second = saveOk(league, league.c()); // c isn't playing but is a member: may record it
        assertThat(first.get("matchNo").asInt()).isEqualTo(1);
        assertThat(second.get("matchNo").asInt()).isEqualTo(2);
        assertThat(first.get("source").asString()).isEqualTo("manual");
        assertThat(read(get("/v1/leagues/" + league.id() + "/bootstrap", null)).get("matches")).hasSize(2);
    }

    @Test
    void theWinnerIsStoredEvenOnAKillDraw() {
        League league = newLeague();
        Map<String, Object> body = matchBody(league, league.a(), league.b(), league.b());
        body.put("score1", 2);
        body.put("score2", 2);
        JsonNode saved = read(saveMatch(league, body, league.a().token(), UUID.randomUUID()));
        assertThat(saved.get("winnerId").asLong()).isEqualTo(league.b().personId());
    }

    @Test
    void aRetriedSaveWithTheSameKeyReturnsTheSameMatch() {
        League league = newLeague();
        UUID key = UUID.randomUUID();
        Map<String, Object> body = matchBody(league, league.a(), league.b(), league.a());
        MvcTestResult first = saveMatch(league, body, league.a().token(), key);
        MvcTestResult retry = saveMatch(league, body, league.a().token(), key);
        assertThat(first).hasStatus(201);
        assertThat(retry).hasStatus(200);
        assertThat(read(retry).get("id").asLong()).isEqualTo(read(first).get("id").asLong());
        assertThat(read(get("/v1/leagues/" + league.id() + "/bootstrap", null)).get("matches")).hasSize(1);

        League other = newLeague();
        assertError(saveMatch(other, matchBody(other, other.a(), other.b(), other.a()), other.a().token(), key),
                409, "IDEMPOTENCY_KEY_REUSED");
    }

    @Test
    void savesAreValidated() {
        League league = newLeague();
        String token = league.a().token();
        Map<String, Object> same = matchBody(league, league.a(), league.a(), league.a());
        assertError(saveMatch(league, same, token, UUID.randomUUID()), 400, "SAME_PLAYER");

        Map<String, Object> badWinner = matchBody(league, league.a(), league.b(), league.c());
        assertError(saveMatch(league, badWinner, token, UUID.randomUUID()), 400, "BAD_WINNER");

        Map<String, Object> badHero = matchBody(league, league.a(), league.b(), league.a());
        badHero.put("character1Id", 99999999L);
        assertError(saveMatch(league, badHero, token, UUID.randomUUID()), 400, "UNKNOWN_HERO");

        Map<String, Object> badRole = matchBody(league, league.a(), league.b(), league.a());
        badRole.put("role", "Jungler");
        assertError(saveMatch(league, badRole, token, UUID.randomUUID()), 400, "UNKNOWN_ROLE");

        Map<String, Object> noHero = matchBody(league, league.a(), league.b(), league.a());
        noHero.remove("character2Id");
        assertError(saveMatch(league, noHero, token, UUID.randomUUID()), 400, "VALIDATION");

        Map<String, Object> negative = matchBody(league, league.a(), league.b(), league.a());
        negative.put("score1", -1);
        assertError(saveMatch(league, negative, token, UUID.randomUUID()), 400, "VALIDATION");

        Map<String, Object> outsider = matchBody(league, league.a(), league.b(), league.a());
        outsider.put("person2Id", createUser(UserRole.PLAYER).getPersonId());
        outsider.put("winnerId", league.a().personId());
        assertError(saveMatch(league, outsider, token, UUID.randomUUID()), 400, "NOT_A_LEAGUE_PLAYER");

        assertError(mvc.post().uri("/v1/leagues/" + league.id() + "/matches")
                .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                .header("Authorization", "Bearer " + token)
                .content(body(matchBody(league, league.a(), league.b(), league.a()))).exchange(), 400, "BAD_REQUEST");
        assertThat(read(get("/v1/leagues/" + league.id() + "/bootstrap", null)).get("matches")).isEmpty();
    }

    @Test
    void onlyMembersAndTheAdminCanSave() {
        League league = newLeague();
        Map<String, Object> body = matchBody(league, league.a(), league.b(), league.a());
        String outsider = accessToken(createUser(UserRole.PLAYER));
        assertError(saveMatch(league, body, outsider, UUID.randomUUID()), 403, "NOT_A_MEMBER");
        assertThat(saveMatch(league, body, league.adminToken(), UUID.randomUUID())).hasStatus(201);
        assertError(postJson("/v1/leagues/" + league.id() + "/matches", body, null), 401, "UNAUTHORIZED");
    }

    @Test
    void battleIdsMustLookRightAndAppearOncePerLeague() {
        League league = newLeague();
        Map<String, Object> body = matchBody(league, league.a(), league.b(), league.a());
        body.put("externalRef", "12345");
        assertError(saveMatch(league, body, league.a().token(), UUID.randomUUID()), 400, "BAD_MATCH_REF");
        body.put("externalRef", "495691682190375505");
        assertThat(saveMatch(league, body, league.a().token(), UUID.randomUUID())).hasStatus(201);
        assertError(saveMatch(league, body, league.a().token(), UUID.randomUUID()), 409, "DUPLICATE_MATCH_REF");
    }

    @Test
    void parallelSavesGetUniqueConsecutiveNumbers() throws Exception {
        League league = newLeague();
        String body = body(matchBody(league, league.a(), league.b(), league.a()));
        HttpClient http = HttpClient.newHttpClient();
        List<Callable<Integer>> saves = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            saves.add(() -> {
                HttpRequest req = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/v1/leagues/" + league.id() + "/matches"))
                        .header("Content-Type", "application/json")
                        .header("Authorization", "Bearer " + league.a().token())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .POST(HttpRequest.BodyPublishers.ofString(body))
                        .build();
                HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
                assertThat(res.statusCode()).isEqualTo(201);
                return json.readTree(res.body()).get("matchNo").asInt();
            });
        }
        Set<Integer> numbers = new HashSet<>();
        try (ExecutorService pool = Executors.newFixedThreadPool(10)) {
            for (Future<Integer> f : pool.invokeAll(saves)) numbers.add(f.get());
        }
        Set<Integer> expected = new HashSet<>();
        for (int i = 1; i <= 20; i++) expected.add(i);
        assertThat(numbers).isEqualTo(expected);
    }

    @Test
    void undoWithinTenSecondsFreesTheNumber() {
        League league = newLeague();
        saveOk(league, league.a());
        JsonNode second = saveOk(league, league.a());
        assertThat(second.get("matchNo").asInt()).isEqualTo(2);

        assertThat(delete(undoUri(league, second), league.a().token())).hasStatus(204);
        assertThat(saveOk(league, league.a()).get("matchNo").asInt()).isEqualTo(2);
    }

    @Test
    void undoIsOnlyForTheSaverInsideTheWindowOnTheLatestMatch() {
        League league = newLeague();
        JsonNode first = saveOk(league, league.a());

        assertError(delete(undoUri(league, first), league.b().token()), 403, "NOT_YOUR_MATCH");

        JsonNode second = saveOk(league, league.a());
        assertError(delete(undoUri(league, first), league.a().token()), 409, "UNDO_TOO_LATE"); // not the latest

        clock.advance(Duration.ofSeconds(11));
        assertError(delete(undoUri(league, second), league.a().token()), 409, "UNDO_TOO_LATE");
    }

    @Test
    void theAdminFixesAndDeletesFromHistory() {
        League league = newLeague();
        JsonNode m1 = saveOk(league, league.a());
        String uri = "/v1/leagues/" + league.id() + "/matches/" + m1.get("id").asLong();

        assertError(patchJson(uri, Map.of("score1", 4), league.a().token()), 403, "FORBIDDEN");

        MvcTestResult fixed = patchJson(uri, Map.of("winnerId", league.b().personId(), "role", "Tank", "score2", 5),
                league.adminToken());
        assertThat(fixed).hasStatusOk();
        assertThat(read(fixed).get("winnerId").asLong()).isEqualTo(league.b().personId());
        assertThat(read(fixed).get("role").asString()).isEqualTo("Tank");
        assertThat(read(fixed).get("score2").asInt()).isEqualTo(5);

        assertError(patchJson(uri, Map.of("winnerId", league.c().personId()), league.adminToken()), 400, "BAD_WINNER");

        assertError(delete(uri, league.a().token()), 403, "FORBIDDEN");
        assertThat(delete(uri, league.adminToken())).hasStatus(204);
        assertError(delete(uri, league.adminToken()), 404, "NOT_FOUND");
        assertThat(read(get("/v1/leagues/" + league.id() + "/bootstrap", null)).get("matches")).isEmpty();
        // Soft delete keeps the number taken: the next save is Match 2, leaving a gap.
        assertThat(saveOk(league, league.a()).get("matchNo").asInt()).isEqualTo(2);
    }

    private static String undoUri(League league, JsonNode match) {
        return "/v1/leagues/" + league.id() + "/matches/" + match.get("id").asLong() + "/undo";
    }
}
