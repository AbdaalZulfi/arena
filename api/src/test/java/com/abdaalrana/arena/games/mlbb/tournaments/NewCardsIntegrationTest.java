package com.abdaalrana.arena.games.mlbb.tournaments;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;

/**
 * The seven cards of 2026-12-18: the answers to a card your opponent plays on themselves (Deny,
 * Switcheroo, Leech), Gauntlet, Dead Weight, Underdog and Last Stand.
 */
class NewCardsIntegrationTest extends IntegrationTest {

    private record Game(League league, long tournamentId, long id, Player p1, Player p2) {

        Player other(Player p) {
            return p == p1 ? p2 : p1;
        }
    }

    /** A live round robin; its first match, made a first to winsNeeded. */
    private Game live(int winsNeeded) {
        League league = newLeague();
        long t = announceTournament(league, "round_robin");
        for (Player p : List.of(league.a(), league.b(), league.c())) {
            assertThat(postJson("/v1/leagues/" + league.id() + "/tournaments/" + t + "/join", Map.of(), p.token())).hasStatusOk();
        }
        MvcTestResult started = postJson("/v1/leagues/" + league.id() + "/tournaments/" + t + "/start", Map.of(), league.adminToken());
        assertThat(started).hasStatusOk();
        JsonNode s = read(started).get("series").get(0);
        long id = s.get("id").asLong();
        sql.sql("update tournament_series set wins_needed = :w where id = :s").param("w", winsNeeded).param("s", id).update();
        return new Game(league, t, id, player(league, s.get("player1Id").asLong()), player(league, s.get("player2Id").asLong()));
    }

    private static Player player(League league, long id) {
        for (Player p : List.of(league.a(), league.b(), league.c())) if (p.userId() == id) return p;
        throw new IllegalArgumentException();
    }

    private void give(Game g, Player p, String key) {
        sql.sql("""
                insert into card_holds (league_id, card_id, user_id, since)
                select :l, id, :u, :at from cards where key = :k""")
                .param("l", g.league().id()).param("u", p.userId()).param("k", key).param("at", Timestamp.from(clock.instant())).update();
    }

    private String me(Game g) {
        return "/v1/me/leagues/" + g.league().id();
    }

    private JsonNode cards(Game g, Player p) {
        MvcTestResult r = get(me(g) + "/series/" + g.id() + "/cards", p.token());
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private JsonNode card(Game g, Player p, String key) {
        for (JsonNode c : cards(g, p).get("mine")) if (c.get("key").asString().equals(key)) return c;
        throw new IllegalStateException("no " + key);
    }

    private JsonNode handOf(Game g, Player p) {
        MvcTestResult r = get("/v1/mlbb/leagues/" + g.league().id() + "/series/" + g.id() + "/hand", p.token());
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private List<Long> hand(Game g, Player p) {
        List<Long> out = new ArrayList<>();
        handOf(g, p).get("heroIds").forEach(n -> out.add(n.asLong()));
        return out;
    }

    private MvcTestResult play(Game g, Player p, String key) {
        return postJson(me(g) + "/series/" + g.id() + "/cards/" + key + "/play", Map.of(), p.token());
    }

    /** p plays a card that waits for the other player's answer. Its play id. */
    private long waiting(Game g, Player p, String key) {
        MvcTestResult r = play(g, p, key);
        assertThat(r).hasStatusOk();
        assertThat(read(r).get("state").asString()).isEqualTo("pending");
        return read(r).get("playId").asLong();
    }

    /** p plays a card on themselves and, if it waits for an answer, the other player lets it go: it has acted. */
    private long played(Game g, Player p, String key) {
        MvcTestResult r = play(g, p, key);
        assertThat(r).hasStatusOk();
        long playId = read(r).get("playId").asLong();
        if (read(r).get("state").asString().equals("pending")) {
            assertThat(postJson(me(g) + "/card-plays/" + playId + "/let-go", Map.of(), g.other(p).token())).hasStatusOk();
        }
        assertThat(stateOf(playId)).isEqualTo("applied");
        return playId;
    }

    private MvcTestResult respond(Game g, long playId, Player p, String key) {
        return postJson(me(g) + "/card-plays/" + playId + "/respond", Map.of("key", key), p.token());
    }

    private String stateOf(long playId) {
        return sql.sql("select state from card_plays where id = :p").param("p", playId).query(String.class).single();
    }

    /** Your cards that can answer the card waiting for your answer. */
    private List<String> answerable(Game g, Player p) {
        List<String> out = new ArrayList<>();
        JsonNode incoming = cards(g, p).get("incoming");
        if (incoming != null && !incoming.isNull()) incoming.get("answerable").forEach(n -> out.add(n.asString()));
        return out;
    }

    /** Both pick their first hero and the game is saved, won by winner. The saved match's id. */
    private long playGame(Game g, Player winner) {
        JsonNode h1 = handOf(g, g.p1());
        long hero1 = h1.get("heroIds").get(0).asLong();
        long hero2 = handOf(g, g.p2()).get("heroIds").get(0).asLong();
        String pick = "/v1/mlbb/leagues/" + g.league().id() + "/series/" + g.id() + "/hand/pick";
        assertThat(postJson(pick, Map.of("heroId", hero1), g.p1().token())).hasStatusOk();
        assertThat(postJson(pick, Map.of("heroId", hero2), g.p2().token())).hasStatusOk();
        Map<String, Object> body = new HashMap<>();
        body.put("role", h1.get("role").asString());
        body.put("player1Id", g.p1().userId());
        body.put("player2Id", g.p2().userId());
        body.put("character1Id", hero1);
        body.put("character2Id", hero2);
        body.put("winnerId", winner.userId());
        body.put("score1", winner == g.p1() ? 3 : 1);
        body.put("score2", winner == g.p2() ? 3 : 1);
        body.put("seriesId", g.id());
        MvcTestResult saved = saveMatch(g.league(), body, g.league().adminToken(), UUID.randomUUID());
        assertThat(saved).hasStatus(201);
        return read(saved).get("id").asLong();
    }

    private int headStart(Game g, Player p) {
        return sql.sql("select " + (p == g.p1() ? "head_start1" : "head_start2") + " from tournament_series where id = :s")
                .param("s", g.id()).query(Integer.class).single();
    }

    // ------------------------------------------------------------------ answers to a card they play on themselves

    @Test
    void aCardYouPlayOnYourselfWaitsForTheirAnswerAndDoesNothingUntilThen() {
        Game g = live(1);
        give(g, g.p1(), "fourth");
        List<Long> before = hand(g, g.p1());

        // Played: it waits, and the hand is as it was (owner 2026-12-19: no effect while it waits).
        long playId = waiting(g, g.p1(), "fourth");
        assertThat(hand(g, g.p1())).isEqualTo(before);
        // It waits whether or not the other player holds an answer, so nobody learns what they hold.
        assertThat(answerable(g, g.p2())).isEmpty();
        assertThat(cards(g, g.p2()).get("incoming").get("playId").asLong()).isEqualTo(playId);
        // Only the other player lets it go.
        assertError(postJson(me(g) + "/card-plays/" + playId + "/let-go", Map.of(), g.p1().token()), 409, "CANT_ANSWER");

        assertThat(postJson(me(g) + "/card-plays/" + playId + "/let-go", Map.of(), g.p2().token())).hasStatusOk();
        assertThat(stateOf(playId)).isEqualTo("applied");
        assertThat(hand(g, g.p1())).hasSize(4);
    }

    @Test
    void denyCancelsACardTheyPlayedOnThemselves() {
        Game g = live(1);
        give(g, g.p1(), "fourth");
        give(g, g.p2(), "deny");
        List<Long> before = hand(g, g.p1());
        // An answer isn't ready until there's a card to answer, and says nothing about it.
        assertThat(card(g, g.p2(), "deny").get("ready").asBoolean()).isFalse();
        assertThat(card(g, g.p2(), "deny").get("reason").isNull()).isTrue();

        long playId = waiting(g, g.p1(), "fourth");
        assertThat(answerable(g, g.p2())).containsExactly("deny");

        assertThat(respond(g, playId, g.p2(), "deny")).hasStatusOk();
        // It never acted.
        assertThat(hand(g, g.p1())).isEqualTo(before);
        assertThat(stateOf(playId)).isEqualTo("cancelled");
        assertError(respond(g, playId, g.p2(), "deny"), 409, "CANT_ANSWER");
    }

    @Test
    void switcherooTurnsTheirCardOnYouInstead() {
        Game g = live(1);
        give(g, g.p1(), "fourth");
        give(g, g.p2(), "switcheroo");
        List<Long> before = hand(g, g.p1());
        long playId = waiting(g, g.p1(), "fourth");

        assertThat(respond(g, playId, g.p2(), "switcheroo")).hasStatusOk();
        assertThat(hand(g, g.p1())).isEqualTo(before);
        assertThat(hand(g, g.p2())).hasSize(4);
        assertThat(stateOf(playId)).isEqualTo("cancelled");
    }

    @Test
    void leechGivesYouTheSameAndTheirsGoesThrough() {
        Game g = live(1);
        give(g, g.p1(), "rampage");
        give(g, g.p2(), "leech");
        long playId = waiting(g, g.p1(), "rampage");
        assertThat(hand(g, g.p1())).hasSize(3);

        assertThat(respond(g, playId, g.p2(), "leech")).hasStatusOk();
        assertThat(hand(g, g.p1())).hasSize(5);
        assertThat(hand(g, g.p2())).hasSize(5);
        assertThat(stateOf(playId)).isEqualTo("applied");
    }

    @Test
    void anAnswerIsForItsOwnKindOfCard() {
        Game g = live(1);
        give(g, g.p1(), "fourth");
        give(g, g.p2(), "freeze");
        // Freeze answers a card played on you, not one they played on themselves.
        long self = waiting(g, g.p1(), "fourth");
        assertThat(answerable(g, g.p2())).isEmpty();
        assertError(respond(g, self, g.p2(), "freeze"), 409, "CANT_ANSWER");

        // And Deny doesn't answer a card played on you.
        Game other = live(1);
        give(other, other.p1(), "peek");
        give(other, other.p2(), "deny");
        long onYou = waiting(other, other.p1(), "peek");
        assertThat(answerable(other, other.p2())).isEmpty();
        assertError(respond(other, onYou, other.p2(), "deny"), 409, "CANT_ANSWER");
    }

    @Test
    void unbrokenIsReadyInAMatchOnceACardOfYoursWasStopped() {
        Game g = live(1);
        give(g, g.p1(), "unbroken");
        give(g, g.p1(), "peek");
        give(g, g.p2(), "ward");
        assertThat(card(g, g.p1(), "unbroken").get("ready").asBoolean()).isFalse();
        assertThat(card(g, g.p1(), "unbroken").get("reason").asString()).isEqualTo("None of your cards was stopped in a tournament that's on.");

        // Their Ward stops your Peek: now Unbroken can bring it back, from the match's own cards.
        played(g, g.p2(), "ward");
        MvcTestResult peek = play(g, g.p1(), "peek");
        assertThat(peek).hasStatusOk();
        assertThat(read(peek).get("state").asString()).isEqualTo("blocked");
        assertThat(card(g, g.p1(), "unbroken").get("ready").asBoolean()).isTrue();
    }

    // ------------------------------------------------------------------ the other four

    @Test
    void gauntletLeavesThemTheHeroYouPointedAt() {
        Game g = live(1);
        give(g, g.p1(), "gauntlet");
        List<Long> theirs = hand(g, g.p2());
        MvcTestResult sent = play(g, g.p1(), "gauntlet");
        assertThat(sent).hasStatusOk();
        long playId = read(sent).get("playId").asLong();
        assertThat(postJson(me(g) + "/card-plays/" + playId + "/let-go", Map.of(), g.p2().token())).hasStatusOk();
        assertThat(stateOf(playId)).isEqualTo("choosing");
        MvcTestResult done = postJson(me(g) + "/card-plays/" + playId + "/choose", Map.of("position", 2), g.p1().token());
        assertThat(done).hasStatusOk();
        // Blind: the line never names the hero.
        assertThat(read(done).get("summary").asString()).contains("threw down the Gauntlet");

        assertThat(hand(g, g.p2())).containsExactly(theirs.get(1));
        assertThat(handOf(g, g.p2()).get("taken")).hasSize(2);
    }

    @Test
    void deadWeightIsARuleBesideWhatTheSpellCardsSay() {
        Game g = live(1);
        give(g, g.p1(), "deadweight");
        MvcTestResult sent = play(g, g.p1(), "deadweight");
        assertThat(sent).hasStatusOk();
        long playId = read(sent).get("playId").asLong();
        MvcTestResult through = postJson(me(g) + "/card-plays/" + playId + "/let-go", Map.of(), g.p2().token());
        assertThat(through).hasStatusOk();
        assertThat(read(through).get("state").asString()).isEqualTo("applied");

        JsonNode rules = cards(g, g.p2()).get("rules");
        assertThat(rules).hasSize(1);
        assertThat(rules.get(0).get("userId").asLong()).isEqualTo(g.p2().userId());
        assertThat(rules.get(0).get("kind").asString()).isEqualTo("must_buy");
        assertThat(rules.get(0).get("what").asString()).isEqualTo("Power Crystal");
    }

    @Test
    void underdogDealsAFourthHeroWhileYouAreBehind() {
        Game g = live(3);
        give(g, g.p1(), "underdog");
        assertThat(card(g, g.p1(), "underdog").get("reason").asString()).isEqualTo("Only while you're behind in a match.");

        playGame(g, g.p2());
        assertThat(card(g, g.p1(), "underdog").get("ready").asBoolean()).isTrue();
        played(g, g.p1(), "underdog");
        assertThat(hand(g, g.p1())).hasSize(4);

        // Still behind in the next game: four again, dealt by itself. Level again: three.
        playGame(g, g.p1());
        assertThat(hand(g, g.p1())).hasSize(3);
        playGame(g, g.p2());
        assertThat(hand(g, g.p1())).hasSize(4);
        assertThat(hand(g, g.p2())).hasSize(3);
    }

    @Test
    void lastStandMakesAWinCountAsTwo() {
        Game g = live(3);
        give(g, g.p1(), "laststand");
        assertThat(card(g, g.p1(), "laststand").get("reason").asString()).isEqualTo("Only when one more loss loses you the match.");
        playGame(g, g.p2());
        playGame(g, g.p2());
        assertThat(card(g, g.p1(), "laststand").get("ready").asBoolean()).isTrue();
        played(g, g.p1(), "laststand");

        long won = playGame(g, g.p1());
        assertThat(headStart(g, g.p1())).isEqualTo(1);
        // 2-2 now: the match goes on.
        assertThat(cards(g, g.p1()).get("game").asInt()).isEqualTo(4);

        // The game is removed: so is its second win.
        assertThat(delete("/v1/mlbb/leagues/" + g.league().id() + "/matches/" + won, g.league().adminToken())).hasStatus2xxSuccessful();
        assertThat(headStart(g, g.p1())).isEqualTo(0);
    }

    @Test
    void aLostLastStandGivesNothing() {
        Game g = live(3);
        give(g, g.p1(), "laststand");
        playGame(g, g.p2());
        playGame(g, g.p2());
        played(g, g.p1(), "laststand");
        playGame(g, g.p2());
        assertThat(headStart(g, g.p1())).isEqualTo(0);
        assertThat(headStart(g, g.p2())).isEqualTo(0);
    }
}
