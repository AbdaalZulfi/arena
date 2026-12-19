package com.abdaalrana.arena.games.mlbb.tournaments;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.cards.CardPlays;
import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.tournaments.SeriesPresence;

/**
 * Watching a match you're not playing (owner 2026-12-19): everyone sees where a match is being played,
 * and what's happening in it as it happens; never a hand, never who holds what.
 */
class WatchIntegrationTest extends IntegrationTest {

    @Autowired
    private SeriesPresence seriesPresence;

    @Autowired
    private CardPlays cardPlays;

    private record Game(League league, long tournamentId, long id, Player p1, Player p2, Player watcher) {
    }

    private Game live() {
        League league = newLeague();
        long t = announceTournament(league, "round_robin");
        List<Player> all = List.of(league.a(), league.b(), league.c());
        for (Player p : all) {
            assertThat(postJson("/v1/leagues/" + league.id() + "/tournaments/" + t + "/join", Map.of(), p.token())).hasStatusOk();
        }
        MvcTestResult started = postJson("/v1/leagues/" + league.id() + "/tournaments/" + t + "/start", Map.of(), league.adminToken());
        assertThat(started).hasStatusOk();
        JsonNode s = read(started).get("series").get(0);
        long one = s.get("player1Id").asLong();
        long two = s.get("player2Id").asLong();
        Player p1 = all.stream().filter(p -> p.userId() == one).findFirst().orElseThrow();
        Player p2 = all.stream().filter(p -> p.userId() == two).findFirst().orElseThrow();
        Player watcher = all.stream().filter(p -> p != p1 && p != p2).findFirst().orElseThrow();
        return new Game(league, t, s.get("id").asLong(), p1, p2, watcher);
    }

    private String me(Game g) {
        return "/v1/me/leagues/" + g.league().id();
    }

    private void give(Game g, Player p, String key) {
        sql.sql("""
                insert into card_holds (league_id, card_id, user_id, since)
                select :l, id, :u, :at from cards where key = :k""")
                .param("l", g.league().id()).param("u", p.userId()).param("k", key).param("at", Timestamp.from(clock.instant())).update();
    }

    private JsonNode watch(Game g) {
        MvcTestResult r = get(me(g) + "/series/" + g.id() + "/watch", g.watcher().token());
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private static List<Long> ids(JsonNode list) {
        List<Long> out = new ArrayList<>();
        list.forEach(n -> out.add(n.asLong()));
        return out;
    }

    private MvcTestResult arrive(Game g, Player p, boolean here) {
        return putJson(me(g) + "/series/" + g.id() + "/presence", Map.of("here", here), p.token());
    }

    @Test
    void everyoneSeesWhereAMatchIsBeingPlayed() {
        Game g = live();
        String live = me(g) + "/series/live";
        assertThat(get(live, null)).hasStatus(401);
        assertThat(get(me(g) + "/series/" + g.id() + "/watch", null)).hasStatus(401);
        assertThat(read(get(live, g.watcher().token()))).isEmpty();
        assertThat(ids(watch(g).get("here"))).isEmpty();

        // Only its two players are ever at a match.
        assertError(arrive(g, g.watcher(), true), 403, "NOT_YOUR_MATCH");
        assertThat(arrive(g, g.p1(), true)).hasStatus(204);
        JsonNode on = read(get(live, g.watcher().token()));
        assertThat(on).hasSize(1);
        assertThat(on.get(0).get("seriesId").asLong()).isEqualTo(g.id());
        assertThat(on.get(0).get("tournamentId").asLong()).isEqualTo(g.tournamentId());
        assertThat(ids(on.get(0).get("here"))).containsExactly(g.p1().userId());
        assertThat(arrive(g, g.p2(), true)).hasStatus(204);
        assertThat(ids(watch(g).get("here"))).containsExactlyInAnyOrder(g.p1().userId(), g.p2().userId());

        // Leaving ends it at once; an app that just went away lapses unless it renews.
        assertThat(arrive(g, g.p2(), false)).hasStatus(204);
        assertThat(ids(watch(g).get("here"))).containsExactly(g.p1().userId());
        clock.advance(Duration.ofSeconds(15));
        assertThat(arrive(g, g.p1(), true)).hasStatus(204);
        clock.advance(Duration.ofSeconds(15));
        assertThat(ids(watch(g).get("here"))).containsExactly(g.p1().userId());
        clock.advance(Duration.ofSeconds(21));
        assertThat(ids(watch(g).get("here"))).isEmpty();
        assertThat(read(get(live, g.watcher().token()))).isEmpty();
    }

    private int events(Game g, String kind) {
        return sql.sql("select count(*) from events_log where league_id = :l and kind = :k")
                .param("l", g.league().id()).param("k", kind).query(Integer.class).single();
    }

    @Test
    void anAppThatWentAwayIsTakenOffAndEveryoneIsTold() {
        Game g = live();
        assertThat(arrive(g, g.p1(), true)).hasStatus(204);
        assertThat(putJson(me(g) + "/series/" + g.id() + "/cards/browsing", Map.of("open", true), g.p1().token())).hasStatus(204);
        int presence = events(g, "tournament.presence");
        int browsing = events(g, "tournament.browsing");

        // Still inside their time: nothing is taken off and nothing is said.
        clock.advance(Duration.ofSeconds(10));
        seriesPresence.lapse();
        cardPlays.lapseBrowsing();
        assertThat(ids(watch(g).get("here"))).containsExactly(g.p1().userId());
        assertThat(ids(watch(g).get("choosing"))).containsExactly(g.p1().userId());
        assertThat(events(g, "tournament.presence")).isEqualTo(presence);
        assertThat(events(g, "tournament.browsing")).isEqualTo(browsing);

        // Their time is up and they never renewed: the server takes them off and says so, once.
        clock.advance(Duration.ofSeconds(30));
        seriesPresence.lapse();
        cardPlays.lapseBrowsing();
        assertThat(ids(watch(g).get("here"))).isEmpty();
        assertThat(ids(watch(g).get("choosing"))).isEmpty();
        assertThat(events(g, "tournament.presence")).isEqualTo(presence + 1);
        assertThat(events(g, "tournament.browsing")).isEqualTo(browsing + 1);
        seriesPresence.lapse();
        cardPlays.lapseBrowsing();
        assertThat(events(g, "tournament.presence")).isEqualTo(presence + 1);
        assertThat(events(g, "tournament.browsing")).isEqualTo(browsing + 1);
    }

    @Test
    void aTournamentMatchIsScoredByItsTwoPlayersAndTheAdminOnly() {
        Game g = live();
        String mlbb = "/v1/mlbb/leagues/" + g.league().id();
        String hand = mlbb + "/series/" + g.id() + "/hand";
        JsonNode h1 = read(get(hand, g.p1().token()));
        long hero1 = h1.get("heroIds").get(0).asLong();
        long hero2 = read(get(hand, g.p2().token())).get("heroIds").get(0).asLong();
        assertThat(postJson(hand + "/pick", Map.of("heroId", hero1), g.p1().token())).hasStatusOk();
        assertThat(postJson(hand + "/pick", Map.of("heroId", hero2), g.p2().token())).hasStatusOk();
        Map<String, Object> start = Map.of("role", h1.get("role").asString(), "player1Id", g.p1().userId(), "character1Id", hero1,
                "player2Id", g.p2().userId(), "character2Id", hero2, "seriesId", g.id());

        // Someone watching can't start it, count on it or save it.
        assertError(putJson(mlbb + "/matches/live", start, g.watcher().token()), 403, "NOT_YOUR_MATCH");
        JsonNode match = read(putJson(mlbb + "/matches/live", start, g.p1().token()));
        String kills = mlbb + "/matches/live/" + match.get("id").asLong() + "/kills";
        assertError(postJson(kills, Map.of("playerId", g.p1().userId(), "delta", 1), g.watcher().token()), 403, "NOT_YOUR_MATCH");

        // Both players and the admin count on the one match; the watcher reads the same count.
        assertThat(putJson(mlbb + "/matches/live", start, g.p2().token())).hasStatusOk();
        assertThat(postJson(kills, Map.of("playerId", g.p1().userId(), "delta", 1), g.p2().token())).hasStatusOk();
        assertThat(postJson(kills, Map.of("playerId", g.p1().userId(), "delta", 1), g.league().adminToken())).hasStatusOk();
        JsonNode seen = bootstrap(g.league().id()).get("live");
        assertThat(seen).hasSize(1);
        assertThat(seen.get(0).get("seriesId").asLong()).isEqualTo(g.id());
        assertThat(seen.get(0).get("kills1").asInt()).isEqualTo(2);

        Map<String, Object> body = new java.util.HashMap<>(start);
        body.put("winnerId", g.p1().userId());
        body.put("score1", 2);
        body.put("score2", 0);
        assertError(saveMatch(g.league(), body, g.watcher().token(), java.util.UUID.randomUUID()), 403, "NOT_YOUR_MATCH");
        assertThat(saveMatch(g.league(), body, g.p2().token(), java.util.UUID.randomUUID())).hasStatus(201);
        assertThat(bootstrap(g.league().id()).get("live")).isEmpty();
    }

    @Test
    void aWatcherSeesTheCardsAsTheyArePlayedAndNeverAHand() {
        Game g = live();
        give(g, g.p1(), "spellban");
        give(g, g.p1(), "peek");
        String feed = "/v1/leagues/" + g.league().id() + "/tournaments/" + g.tournamentId() + "/card-plays";
        assertThat(watch(g).get("game").asInt()).isEqualTo(1);
        assertThat(read(get(feed, g.watcher().token()))).isEmpty();

        // A player has their cards open: a watcher sees that they're choosing, never how many or which.
        assertThat(putJson(me(g) + "/series/" + g.id() + "/cards/browsing", Map.of("open", true), g.p1().token())).hasStatus(204);
        JsonNode choosing = watch(g);
        assertThat(ids(choosing.get("choosing"))).containsExactly(g.p1().userId());
        assertThat(choosing.toString()).doesNotContain("spellban").doesNotContain("peek");

        // The card shows the moment it's played, still waiting for the other player's answer.
        MvcTestResult played = postJson(me(g) + "/series/" + g.id() + "/cards/spellban/play", Map.of(), g.p1().token());
        assertThat(played).hasStatusOk();
        long playId = read(played).get("playId").asLong();
        JsonNode waiting = read(get(feed, g.watcher().token()));
        assertThat(waiting).hasSize(1);
        assertThat(waiting.get(0).get("key").asString()).isEqualTo("spellban");
        assertThat(waiting.get(0).get("state").asString()).isEqualTo("pending");
        assertThat(waiting.get(0).get("userId").asLong()).isEqualTo(g.p1().userId());

        // Let through and the spell named: the rule it put on the game is there for a watcher too.
        assertThat(postJson(me(g) + "/card-plays/" + playId + "/let-go", Map.of(), g.p2().token())).hasStatusOk();
        assertThat(watch(g).get("rules")).isEmpty();
        assertThat(postJson(me(g) + "/card-plays/" + playId + "/choose", Map.of("option", "Flicker"), g.p1().token())).hasStatusOk();
        JsonNode ruled = watch(g);
        assertThat(ruled.get("rules")).hasSize(1);
        assertThat(ruled.get("rules").get(0).get("userId").asLong()).isEqualTo(g.p2().userId());
        assertThat(ruled.get("rules").get(0).get("kind").asString()).isEqualTo("cant_take");
        assertThat(ruled.get("rules").get(0).get("what").asString()).isEqualTo("Flicker");
        assertThat(read(get(feed, g.watcher().token())).get(0).get("state").asString()).isEqualTo("applied");

        // Nothing a watcher is given says what anyone holds: no hand, no hero before both are in.
        String hand = "/v1/mlbb/leagues/" + g.league().id() + "/series/" + g.id() + "/hand";
        assertError(get(hand, g.watcher().token()), 403, "NOT_YOUR_MATCH");
        long hero = read(get(hand, g.p1().token())).get("heroIds").get(0).asLong();
        assertThat(postJson(hand + "/pick", Map.of("heroId", hero), g.p1().token())).hasStatusOk();
        JsonNode faceOff = read(get("/v1/mlbb/leagues/" + g.league().id() + "/series/" + g.id() + "/face-off", g.watcher().token()));
        assertThat(faceOff.get("picked1").asBoolean() || faceOff.get("picked2").asBoolean()).isTrue();
        assertThat(faceOff.get("hero1").isNull()).isTrue();
        assertThat(faceOff.get("hero2").isNull()).isTrue();
        assertThat(ruled.toString()).doesNotContain("heroIds");
    }
}
