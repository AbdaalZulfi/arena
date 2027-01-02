package com.abdaalrana.arena.notifications;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.tournaments.TournamentService;

/** Push notifications from tournaments (PLAN.md 3.10): who gets what, and never a hero. */
class PushIntegrationTest extends IntegrationTest {

    @Autowired
    private TournamentService service;

    @Autowired
    private JdbcClient jdbc;

    @BeforeEach
    void clearPushes() {
        pushes.clear();
    }

    private static String base(League league) {
        return "/v1/leagues/" + league.id() + "/tournaments";
    }

    private JsonNode announce(League league, String format) {
        return tournament(league, announceTournament(league, format));
    }

    private JsonNode act(League league, JsonNode t, String action, String token) {
        MvcTestResult r = postJson(base(league) + "/" + t.get("id").asLong() + "/" + action, Map.of(), token);
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private JsonNode tournament(League league, long id) {
        return read(get(base(league) + "/" + id, null));
    }

    private Player player(League league, long id) {
        for (Player p : List.of(league.a(), league.b(), league.c())) if (p.userId() == id) return p;
        throw new IllegalArgumentException();
    }

    private long pickFirst(League league, JsonNode s, Player p) {
        String path = "/v1/mlbb/leagues/" + league.id() + "/series/" + s.get("id").asLong() + "/hand";
        long hero = read(get(path, p.token())).get("heroIds").get(0).asLong();
        assertThat(postJson(path + "/pick", Map.of("heroId", hero), p.token())).hasStatusOk();
        return hero;
    }

    /** Each game: both pick from that game's hand, then it's saved with player 1 winning, until the series is decided. */
    private void playOut(League league, long tournamentId, JsonNode s) {
        Player p1 = player(league, s.get("player1Id").asLong());
        Player p2 = player(league, s.get("player2Id").asLong());
        for (int g = 0; g < 5; g++) {
            JsonNode now = null;
            for (JsonNode x : tournament(league, tournamentId).get("series")) if (x.get("id").asLong() == s.get("id").asLong()) now = x;
            if (now == null || now.hasNonNull("winnerId")) break;
            long h1 = pickFirst(league, now, p1);
            long h2 = pickFirst(league, now, p2);
            Map<String, Object> body = new HashMap<>();
            body.put("role", now.get("role").asString());
            body.put("player1Id", p1.userId());
            body.put("player2Id", p2.userId());
            body.put("character1Id", h1);
            body.put("character2Id", h2);
            body.put("winnerId", p1.userId());
            body.put("score1", 3);
            body.put("score2", 1);
            body.put("seriesId", s.get("id").asLong());
            assertThat(saveMatch(league, body, league.adminToken(), UUID.randomUUID())).hasStatus(201);
        }
    }

    private static List<String> headings(List<PushMessage> list) {
        List<String> out = new ArrayList<>();
        list.forEach(m -> out.add(m.heading()));
        return out;
    }

    @Test
    void announcingTellsEveryoneButTheAdmin() {
        League league = newLeague();
        JsonNode t = announce(league, "round_robin");
        String title = t.get("title").asString();
        for (Player p : List.of(league.a(), league.b(), league.c())) {
            assertThat(headings(pushes.to(p.userId()))).containsExactly("New title up for grabs: " + title);
        }
        assertThat(pushes.to(read(get("/v1/me", league.adminToken())).get("id").asLong())).isEmpty();
        // A card may be on the line too (PLAN.md 3.9): " On the line: X."
        assertThat(pushes.all().get(0).body()).startsWith("Nobody holds it yet. Join in.");
        assertThat(pushes.all().get(0).path()).isEqualTo("/tournaments/" + t.get("id").asLong());
    }

    @Test
    void aPlayerWithoutALoginGetsNothing() {
        League league = newLeague();
        jdbc.sql("update users set username = null, password_hash = null where id = :u").param("u", league.c().userId()).update();
        announce(league, "round_robin");
        assertThat(pushes.to(league.c().userId())).isEmpty();
        assertThat(pushes.to(league.a().userId())).hasSize(1);
    }

    @Test
    void picksTellTheOpponentWhoPickedButNeverWhat() {
        League league = newLeague();
        JsonNode t = announce(league, "round_robin");
        for (Player p : List.of(league.a(), league.b(), league.c())) act(league, t, "join", p.token());
        pushes.clear();
        JsonNode live = act(league, t, "start", league.adminToken());
        for (Player p : List.of(league.a(), league.b(), league.c())) {
            assertThat(headings(pushes.to(p.userId()))).containsExactly(t.get("title").asString() + " is live");
        }

        JsonNode s = live.get("series").get(0);
        Player p1 = player(league, s.get("player1Id").asLong());
        Player p2 = player(league, s.get("player2Id").asLong());
        pushes.clear();
        long hero = pickFirst(league, s, p1);
        assertThat(pushes.to(p1.userId())).isEmpty();
        List<PushMessage> toP2 = pushes.to(p2.userId());
        assertThat(headings(toP2)).containsExactly(p1.user().getName() + " has picked");
        String heroName = characters.findById(hero).orElseThrow().getName();
        assertThat(toP2.get(0).heading() + toP2.get(0).body()).doesNotContain(heroName);

        // Changing the pick says nothing new; the second player's pick tells the first that both are in.
        String path = "/v1/mlbb/leagues/" + league.id() + "/series/" + s.get("id").asLong() + "/hand";
        long other = read(get(path, p1.token())).get("heroIds").get(1).asLong();
        assertThat(postJson(path + "/pick", Map.of("heroId", other), p1.token())).hasStatusOk();
        assertThat(pushes.to(p2.userId())).hasSize(1);
        pickFirst(league, s, p2);
        assertThat(headings(pushes.to(p1.userId()))).containsExactly("Heroes are in");
    }

    @Test
    void aKnockoutTellsTheNextPlayersTheyreUpAndTheChampionTakesItFromTheHolder() {
        League league = newLeague();
        JsonNode t = announce(league, "double_elim");
        long id = t.get("id").asLong();
        for (Player p : List.of(league.a(), league.b(), league.c())) act(league, t, "join", p.token());
        act(league, t, "start", league.adminToken());
        // b holds this title (as if from an earlier tournament): whoever wins takes it from b, unless b wins.
        jdbc.sql("insert into title_holds (league_id, title_id, user_id, tournament_id, since) values (:l, :title, :u, :t, now())")
                .param("l", league.id()).param("title", t.get("titleId").asLong()).param("u", league.b().userId()).param("t", id).update();

        for (JsonNode s : tournament(league, id).get("series")) {
            if (s.get("stage").asString().equals("group")) playOut(league, id, s);
        }
        JsonNode rung = null;
        for (JsonNode s : tournament(league, id).get("series")) if (s.get("stage").asString().equals("upper")) { rung = s; break; }
        assertThat(rung.hasNonNull("player1Id")).isTrue();
        for (String side : List.of("player1Id", "player2Id")) {
            assertThat(headings(pushes.to(rung.get(side).asLong()))).contains("You're up: the upper semi");
        }

        pushes.clear();
        playOut(league, id, rung);
        // Between games both hear the next one is on, with its own role (every game is its own round).
        assertThat(headings(pushes.to(rung.get("player1Id").asLong()))).anyMatch(h -> h.startsWith("Game 2"));
        for (String stage : List.of("upper", "lower", "grand")) {
            for (JsonNode s : tournament(league, id).get("series")) {
                if (!s.get("stage").asString().equals(stage) || s.hasNonNull("winnerId")) continue;
                String called = "You're up: the " + (stage.equals("grand") ? "grand" : stage) + " final";
                assertThat(headings(pushes.to(s.get("player1Id").asLong()))).contains(called);
                playOut(league, id, s);
            }
        }

        JsonNode done = tournament(league, id);
        assertThat(done.get("status").asString()).isEqualTo("finished");
        long champ = done.get("championUserId").asLong();
        String title = done.get("title").asString();
        String champName = player(league, champ).user().getName();
        assertThat(headings(pushes.to(champ))).contains("♛ You took " + title);
        if (champ != league.b().userId()) {
            assertThat(headings(pushes.to(league.b().userId()))).contains(champName + " took " + title + " from you");
            Player third = List.of(league.a(), league.c()).stream().filter(p -> p.userId() != champ).findFirst().orElseThrow();
            assertThat(headings(pushes.to(third.userId()))).contains("♛ " + champName + " took " + title);
        }
    }

    @Test
    void theClimbTellsWhoMustPickAgainAndWhenTheNextRoundIsOn() {
        League league = newLeague();
        JsonNode t = announce(league, "climb");
        long id = t.get("id").asLong();
        for (Player p : List.of(league.a(), league.b(), league.c())) act(league, t, "join", p.token());
        act(league, t, "start", league.adminToken());
        List<JsonNode> games = new ArrayList<>();
        tournament(league, id).get("series").forEach(games::add);
        // Player 1 of the first game picks for their other game too, then wins the first: a step up, so they pick again.
        JsonNode first = games.get(0);
        Player winner = player(league, first.get("player1Id").asLong());
        JsonNode other = games.stream().skip(1).filter(s -> s.get("player1Id").asLong() == winner.userId() || s.get("player2Id").asLong() == winner.userId())
                .findFirst().orElseThrow();
        pickFirst(league, other, winner);
        pushes.clear();
        playOut(league, id, first);
        assertThat(headings(pushes.to(winner.userId()))).contains("You're on step 1 now");
        assertThat(headings(pushes.to(first.get("player2Id").asLong()))).noneMatch(h -> h.startsWith("You're "));
        for (JsonNode s : games.subList(1, 3)) playOut(league, id, s);
        for (Player p : List.of(league.a(), league.b(), league.c())) assertThat(headings(pushes.to(p.userId()))).containsOnlyOnce("Round 2 is on");
    }

    @Test
    void cancellingTellsThePlayers() {
        League league = newLeague();
        JsonNode t = announce(league, "round_robin");
        act(league, t, "join", league.a().token());
        pushes.clear();
        act(league, t, "cancel", league.adminToken());
        assertThat(headings(pushes.to(league.a().userId()))).containsExactly(t.get("title").asString() + " is off");
        assertThat(pushes.to(league.b().userId())).isEmpty();
    }

    @Test
    void withTheAppOnTheyGetItInTheAppOnlyUntilItStopsCheckingIn() {
        League league = newLeague();
        assertThat(get("/v1/me/push", null)).hasStatus(401);
        assertThat(read(get("/v1/me/push", league.a().token())).get("inApp").asBoolean()).isFalse();
        MvcTestResult on = putJson("/v1/me/push/app", Map.of("on", true), league.a().token());
        assertThat(on).hasStatusOk();
        assertThat(read(on).get("inApp").asBoolean()).isTrue();

        announce(league, "round_robin");
        assertThat(pushes.to(league.a().userId())).singleElement().satisfies(m -> assertThat(m.appOnly()).isTrue());
        assertThat(pushes.to(league.b().userId())).singleElement().satisfies(m -> assertThat(m.appOnly()).isFalse());

        // An app that stops checking in (uninstalled) falls back to the browser after 30 days.
        clock.advance(Duration.ofDays(31));
        assertThat(read(get("/v1/me/push", league.a().token())).get("inApp").asBoolean()).isFalse();
        // Turning push off in the app sends everything to the browser again straight away.
        assertThat(putJson("/v1/me/push/app", Map.of("on", true), league.b().token())).hasStatusOk();
        assertThat(read(putJson("/v1/me/push/app", Map.of("on", false), league.b().token())).get("inApp").asBoolean()).isFalse();
        assertThat(putJson("/v1/me/push/app", Map.of(), league.b().token())).hasStatus(400);
    }
}
