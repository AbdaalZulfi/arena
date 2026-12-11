package com.abdaalrana.arena.events;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;

/** Streams /events over real HTTP, the way phones will. */
class EventsIntegrationTest extends IntegrationTest {

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    @Test
    void aSavedMatchReachesListenersOfThatLeague() throws Exception {
        League league = newLeague();
        CompletableFuture<List<String>> received = listen(league.id(), null, "match.created");
        waitForListener(league.id());

        JsonNode saved = saveOk(league, league.a());

        List<String> lines = received.get(5, TimeUnit.SECONDS);
        JsonNode data = json.readTree(dataOf(lines));
        assertThat(data.get("kind").asString()).isEqualTo("match.created");
        assertThat(data.get("payload").get("id").asLong()).isEqualTo(saved.get("id").asLong());
        assertThat(data.get("version").asLong()).isEqualTo(data.get("id").asLong());
        assertThat(lines).anyMatch(l -> l.startsWith("id:"));
    }

    @Test
    void aReconnectingClientGetsWhatItMissed() throws Exception {
        League league = newLeague();
        long version = read(get("/v1/leagues/" + league.id() + "/bootstrap", null)).get("version").asLong();
        JsonNode saved = saveOk(league, league.a()); // happens while "offline"

        List<String> lines = listen(league.id(), version, "match.created").get(5, TimeUnit.SECONDS);
        assertThat(json.readTree(dataOf(lines)).get("payload").get("id").asLong()).isEqualTo(saved.get("id").asLong());
    }

    @Test
    void anUnknownLeagueHasNoStream() {
        assertError(get("/v1/leagues/999999/events", null), 404, "NOT_FOUND");
    }

    /** Reads the stream until an event of `kind` arrives; returns that event's lines. */
    private CompletableFuture<List<String>> listen(Long leagueId, Long lastEventId, String kind) {
        HttpRequest.Builder req = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/v1/leagues/" + leagueId + "/events"))
                .header("Accept", "text/event-stream");
        if (lastEventId != null) req.header("Last-Event-ID", Long.toString(lastEventId));
        return http.sendAsync(req.GET().build(), HttpResponse.BodyHandlers.ofInputStream()).thenApply(res -> {
            assertThat(res.statusCode()).isEqualTo(200);
            assertThat(res.headers().firstValue("X-Accel-Buffering")).hasValue("no");
            try (BufferedReader in = new BufferedReader(new InputStreamReader(res.body(), StandardCharsets.UTF_8))) {
                List<String> event = new ArrayList<>();
                String line;
                while ((line = in.readLine()) != null) {
                    if (line.isEmpty()) {
                        if (event.stream().anyMatch(l -> l.equals("event:" + kind))) return event;
                        event = new ArrayList<>();
                    } else {
                        event.add(line);
                    }
                }
                throw new AssertionError("stream ended before " + kind);
            } catch (java.io.IOException e) {
                throw new IllegalStateException(e);
            }
        });
    }

    private void waitForListener(Long leagueId) throws InterruptedException {
        SseHub hub = hub();
        for (int i = 0; i < 50 && hub.listenerCount(leagueId) == 0; i++) Thread.sleep(50);
        assertThat(hub.listenerCount(leagueId)).isPositive();
    }

    @org.springframework.beans.factory.annotation.Autowired
    private SseHub sseHub;

    private SseHub hub() {
        return sseHub;
    }

    private static String dataOf(List<String> lines) {
        return lines.stream().filter(l -> l.startsWith("data:")).map(l -> l.substring(5)).findFirst().orElseThrow();
    }
}
