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

/** Playing power cards in tournament games (PLAN.md 3.9; user decisions 2026-12-17). */
class CardPlaysIntegrationTest extends IntegrationTest {

    /** A live round robin of a, b and c, and its first series with its two players. */
    private record Game(League league, long tournamentId, JsonNode series, List<JsonNode> all, Player p1, Player p2) {

        long id() {
            return series.get("id").asLong();
        }
    }

    private Game live() {
        League league = newLeague();
        long t = announceTournament(league, "round_robin");
        for (Player p : List.of(league.a(), league.b(), league.c())) {
            assertThat(postJson("/v1/leagues/" + league.id() + "/tournaments/" + t + "/join", Map.of(), p.token())).hasStatusOk();
        }
        MvcTestResult started = postJson("/v1/leagues/" + league.id() + "/tournaments/" + t + "/start", Map.of(), league.adminToken());
        assertThat(started).hasStatusOk();
        List<JsonNode> all = new ArrayList<>();
        read(started).get("series").forEach(all::add);
        JsonNode s = all.get(0);
        return new Game(league, t, s, all, player(league, s.get("player1Id").asLong()), player(league, s.get("player2Id").asLong()));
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

    private String seriesPath(Game g, long seriesId) {
        return "/v1/me/leagues/" + g.league().id() + "/series/" + seriesId + "/cards";
    }

    private JsonNode cards(Game g, Player p) {
        MvcTestResult r = get(seriesPath(g, g.id()), p.token());
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private MvcTestResult play(Game g, long seriesId, Player p, String key, Map<String, Object> body) {
        return postJson(seriesPath(g, seriesId) + "/" + key + "/play", body, p.token());
    }

    private JsonNode played(Game g, Player p, String key) {
        return played(g, p, key, Map.of());
    }

    /** Plays it and, when it waits for the other player's answer, has them let it go: what it did in the end. */
    private JsonNode played(Game g, Player p, String key, Map<String, Object> body) {
        MvcTestResult r = play(g, g.id(), p, key, body);
        assertThat(r).hasStatusOk();
        JsonNode sent = read(r);
        if (!sent.get("state").asString().equals("pending")) return chosen(g, p, sent);
        MvcTestResult through = letGo(g, sent.get("playId").asLong(), p == g.p1() ? g.p2() : g.p1());
        assertThat(through).hasStatusOk();
        return chosen(g, p, read(through));
    }

    /** A card that asks for a choice asks once it's through: the first of what's there. */
    private JsonNode chosen(Game g, Player p, JsonNode r) {
        if (!r.get("state").asString().equals("choosing")) return r;
        MvcTestResult done = choose(g, r.get("playId").asLong(), p, Map.of("position", 1));
        assertThat(done).hasStatusOk();
        return read(done);
    }

    private MvcTestResult choose(Game g, long playId, Player p, Map<String, Object> body) {
        return postJson("/v1/me/leagues/" + g.league().id() + "/card-plays/" + playId + "/choose", body, p.token());
    }

    /** Plays a card on the other player that now waits for their answer. */
    private JsonNode waiting(Game g, Player p, String key) {
        MvcTestResult r = play(g, g.id(), p, key, Map.of());
        assertThat(r).hasStatusOk();
        JsonNode sent = read(r);
        assertThat(sent.get("state").asString()).isEqualTo("pending");
        return sent;
    }

    private MvcTestResult letGo(Game g, long playId, Player p) {
        return postJson("/v1/me/leagues/" + g.league().id() + "/card-plays/" + playId + "/let-go", Map.of(), p.token());
    }

    /** How many heroes in the hands of this match aren't of the role. */
    private int outOfRole(Game g, String role) {
        return sql.sql("""
                select count(*) from mlbb_hands h join characters c on c.id = h.character_id
                where h.series_id = :s and lower(c.primary_role) <> lower(:r) and lower(coalesce(c.secondary_role, '')) <> lower(:r)""")
                .param("s", g.id()).param("r", role).query(Integer.class).single();
    }

    private String stateOf(long playId) {
        return sql.sql("select state from card_plays where id = :p").param("p", playId).query(String.class).single();
    }

    /** What a play wrote down (card_effects), as "kind user hero". */
    private List<String> effects(long playId) {
        return sql.sql("select kind, user_id, hero_id from card_effects where play_id = :p order by id").param("p", playId)
                .query((rs, n) -> rs.getString(1) + " " + rs.getObject(2) + " " + rs.getObject(3)).list();
    }

    private JsonNode hand(Game g, long seriesId, Player p) {
        MvcTestResult r = get("/v1/mlbb/leagues/" + g.league().id() + "/series/" + seriesId + "/hand", p.token());
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private List<Long> heroes(Game g, Player p) {
        return ids(hand(g, g.id(), p).get("heroIds"));
    }

    private static List<Long> ids(JsonNode array) {
        List<Long> out = new ArrayList<>();
        array.forEach(n -> out.add(n.asLong()));
        return out;
    }

    /** Gives p2 three heroes none of which p1 holds (two hands can share a hero). */
    private void apart(Game g) {
        List<Long> mine = heroes(g, g.p1());
        List<Long> others = characters.findByGameIdOrderByNameAsc("mlbb").stream().filter(c -> c.isActive() && !mine.contains(c.getId()))
                .map(c -> c.getId()).limit(3).toList();
        sql.sql("delete from mlbb_hands where series_id = :s and user_id = :u").param("s", g.id()).param("u", g.p2().userId()).update();
        for (int i = 0; i < others.size(); i++) {
            sql.sql("insert into mlbb_hands (series_id, user_id, game, position, character_id) values (:s, :u, 1, :p, :c)")
                    .param("s", g.id()).param("u", g.p2().userId()).param("p", i + 1).param("c", others.get(i)).update();
        }
    }

    private MvcTestResult pick(Game g, Player p, long hero) {
        return postJson("/v1/mlbb/leagues/" + g.league().id() + "/series/" + g.id() + "/hand/pick", Map.of("heroId", hero), p.token());
    }

    private JsonNode state(Game g, Player p, String key) {
        for (JsonNode c : cards(g, p).get("mine")) if (c.get("key").asString().equals(key)) return c;
        throw new IllegalStateException("no " + key);
    }

    /** Both pick their first hero and the game is saved, won by winner. */
    private void playGame(Game g, Player winner) {
        long h1 = heroes(g, g.p1()).get(0);
        long h2 = heroes(g, g.p2()).get(0);
        assertThat(pick(g, g.p1(), h1)).hasStatusOk();
        assertThat(pick(g, g.p2(), h2)).hasStatusOk();
        Map<String, Object> body = new HashMap<>();
        body.put("role", hand(g, g.id(), g.p1()).get("role").asString());
        body.put("player1Id", g.p1().userId());
        body.put("player2Id", g.p2().userId());
        body.put("character1Id", h1);
        body.put("character2Id", h2);
        body.put("winnerId", winner.userId());
        body.put("score1", 3);
        body.put("score2", 1);
        body.put("seriesId", g.id());
        assertThat(saveMatch(g.league(), body, g.league().adminToken(), UUID.randomUUID())).hasStatus(201);
    }

    // ------------------------------------------------------------------ the rules

    @Test
    void onlyYourOwnCardsAndOnlyInYourMatch() {
        Game g = live();
        give(g, g.p1(), "reroll");
        assertThat(get(seriesPath(g, g.id()), null)).hasStatus(401);
        Player outsider = List.of(g.league().a(), g.league().b(), g.league().c()).stream()
                .filter(p -> p != g.p1() && p != g.p2()).findFirst().orElseThrow();
        assertError(get(seriesPath(g, g.id()), outsider.token()), 403, "NOT_YOUR_MATCH");
        assertThat(cards(g, g.p2()).get("mine")).isEmpty();
        assertThat(state(g, g.p1(), "reroll").get("ready").asBoolean()).isTrue();
        assertError(play(g, g.id(), g.p2(), "reroll", Map.of()), 409, "NOT_YOUR_CARD");
    }

    @Test
    void oneCardAGameUntilBothHeroesAreInAndOnceATournament() {
        Game g = live();
        give(g, g.p1(), "reroll");
        give(g, g.p1(), "fourth");
        List<Long> before = heroes(g, g.p1());
        assertThat(played(g, g.p1(), "reroll").get("state").asString()).isEqualTo("applied");
        List<Long> after = heroes(g, g.p1());
        assertThat(after).hasSize(3).doesNotContainAnyElementsOf(before);
        assertError(play(g, g.id(), g.p1(), "fourth", Map.of()), 409, "CANT_PLAY");
        assertThat(state(g, g.p1(), "fourth").get("reason").asString()).isEqualTo("One card a game.");

        // Picked: your cards are still open (owner 2026-12-18), until both heroes are in. Another match of
        // the tournament: Reroll is used, Fourth card isn't.
        give(g, g.p2(), "peek");
        assertThat(pick(g, g.p2(), heroes(g, g.p2()).get(0))).hasStatusOk();
        assertThat(state(g, g.p2(), "peek").get("ready").asBoolean()).isTrue();
        assertThat(pick(g, g.p1(), after.get(0))).hasStatusOk();
        assertThat(state(g, g.p2(), "peek").get("reason").asString()).isEqualTo("Both heroes are in.");
        assertError(play(g, g.id(), g.p2(), "peek", Map.of()), 409, "CANT_PLAY");
        JsonNode other = g.all().stream().filter(x -> x != g.series()
                && (x.get("player1Id").asLong() == g.p1().userId() || x.get("player2Id").asLong() == g.p1().userId())).findFirst().orElseThrow();
        assertError(play(g, other.get("id").asLong(), g.p1(), "reroll", Map.of()), 409, "CANT_PLAY");
        assertThat(play(g, other.get("id").asLong(), g.p1(), "fourth", Map.of())).hasStatusOk();
    }

    // ------------------------------------------------------------------ your own hand

    @Test
    void fourthCardRampageAndSecondWindGrowYourHand() {
        Game g = live();
        give(g, g.p1(), "fourth");
        give(g, g.p2(), "rampage");
        played(g, g.p1(), "fourth");
        played(g, g.p2(), "rampage");
        assertThat(heroes(g, g.p1())).hasSize(4).doesNotHaveDuplicates();
        assertThat(heroes(g, g.p2())).hasSize(5).doesNotHaveDuplicates();

        // Second wind: the hero p1 played in this match comes back in their next one.
        long playedHero = heroes(g, g.p1()).get(0);
        playGame(g, g.p1());
        JsonNode next = g.all().stream().filter(x -> x != g.series()
                && (x.get("player1Id").asLong() == g.p1().userId() || x.get("player2Id").asLong() == g.p1().userId())).findFirst().orElseThrow();
        give(g, g.p1(), "secondwind");
        assertThat(ids(hand(g, next.get("id").asLong(), g.p1()).get("heroIds"))).doesNotContain(playedHero);
        // A card on yourself waits for the other player's answer: they let it go.
        MvcTestResult wind = play(g, next.get("id").asLong(), g.p1(), "secondwind", Map.of());
        assertThat(wind).hasStatusOk();
        long other = next.get("player1Id").asLong() == g.p1().userId() ? next.get("player2Id").asLong() : next.get("player1Id").asLong();
        assertThat(letGo(g, read(wind).get("playId").asLong(), player(g.league(), other))).hasStatusOk();
        assertThat(ids(hand(g, next.get("id").asLong(), g.p1()).get("heroIds"))).hasSize(4).contains(playedHero);
    }

    @Test
    void clutchIsOnlyForAFinal() {
        Game g = live();
        give(g, g.p1(), "clutch");
        assertThat(state(g, g.p1(), "clutch").get("reason").asString()).isEqualTo("Only in a final.");
    }

    // ------------------------------------------------------------------ on the opponent

    @Test
    void stealTakesAnUnpickedHeroIntoYourHandAndNeverTheirPick() {
        Game g = live();
        give(g, g.p1(), "steal");
        apart(g);
        List<Long> theirs = heroes(g, g.p2());
        long theirPick = theirs.get(0);
        assertThat(pick(g, g.p2(), theirPick)).hasStatusOk();
        assertThat(cards(g, g.p1()).get("opponentUnpicked").asInt()).isEqualTo(2);
        JsonNode r = played(g, g.p1(), "steal");
        for (Long h : theirs) assertThat(r.get("summary").asString()).doesNotContain(characters.findById(h).orElseThrow().getName());
        List<Long> left = heroes(g, g.p2());
        assertThat(left).hasSize(2).contains(theirPick);
        Long taken = theirs.stream().filter(h -> !left.contains(h)).findFirst().orElseThrow();
        assertThat(heroes(g, g.p1())).hasSize(4).contains(taken);
        assertThat(hand(g, g.id(), g.p2()).get("pickedHeroId").asLong()).isEqualTo(theirPick);
        // Written down privately, hero and all.
        assertThat(effects(r.get("playId").asLong())).containsExactly("hero_taken " + g.p2().userId() + " " + taken, "hero_added " + g.p1().userId() + " " + taken);
    }

    @Test
    void copycatCopiesAndSabotageStrikes() {
        Game g = live();
        give(g, g.p1(), "copycat");
        give(g, g.p2(), "sabotage");
        apart(g);
        List<Long> twos = heroes(g, g.p2());
        played(g, g.p1(), "copycat", Map.of("position", 2));
        assertThat(heroes(g, g.p1())).hasSize(4).contains(twos.get(1));
        assertThat(heroes(g, g.p2())).isEqualTo(twos);
        // Whoever was copied sees which hero it was; whoever copied gets no mark.
        JsonNode copied = hand(g, g.id(), g.p2()).get("copiedHeroIds");
        assertThat(copied).hasSize(1);
        assertThat(copied.get(0).asLong()).isEqualTo(twos.get(1));
        assertThat(hand(g, g.id(), g.p1()).get("copiedHeroIds")).isEmpty();
        played(g, g.p2(), "sabotage");
        assertThat(heroes(g, g.p1())).hasSize(3);
    }

    @Test
    void swapTradesHandsAndBothPickAgain() {
        Game g = live();
        give(g, g.p1(), "swap");
        List<Long> mine = heroes(g, g.p1());
        List<Long> theirs = heroes(g, g.p2());
        assertThat(pick(g, g.p2(), theirs.get(0))).hasStatusOk();
        played(g, g.p1(), "swap");
        assertThat(heroes(g, g.p1())).isEqualTo(theirs);
        assertThat(heroes(g, g.p2())).isEqualTo(mine);
        assertThat(hand(g, g.id(), g.p2()).get("pickedHeroId").isNull()).isTrue();
    }

    @Test
    void peekShowsTheirHandAndTauntMakesThemPickFirst() {
        Game g = live();
        give(g, g.p1(), "peek");
        give(g, g.p2(), "taunt");
        played(g, g.p1(), "peek");
        assertThat(ids(hand(g, g.id(), g.p1()).get("opponentHeroIds"))).isEqualTo(heroes(g, g.p2()));
        assertThat(hand(g, g.id(), g.p2()).get("opponentHeroIds")).isEmpty();

        played(g, g.p2(), "taunt");
        assertThat(hand(g, g.id(), g.p2()).get("waitForOpponent").asBoolean()).isTrue();
        assertError(pick(g, g.p2(), heroes(g, g.p2()).get(0)), 409, "WAIT_FOR_OPPONENT");
        long p1Hero = heroes(g, g.p1()).get(1);
        assertThat(pick(g, g.p1(), p1Hero)).hasStatusOk();
        JsonNode h2 = hand(g, g.id(), g.p2());
        assertThat(h2.get("opponentPickId").asLong()).isEqualTo(p1Hero);
        assertThat(h2.get("waitForOpponent").asBoolean()).isFalse();
        assertThat(pick(g, g.p2(), heroes(g, g.p2()).get(0))).hasStatusOk();
        // Peek never shows which one they picked.
        assertThat(hand(g, g.id(), g.p1()).get("opponentPickId").isNull()).isTrue();
    }

    @Test
    void callTheRoleAndVetoChangeTheRoleAndDealAgain() {
        Game g = live();
        give(g, g.p1(), "call");
        give(g, g.p2(), "veto");
        String role = hand(g, g.id(), g.p1()).get("role").asString();
        JsonNode roles = cards(g, g.p1()).get("roles");
        String chosen = null;
        for (JsonNode r : roles) if (!r.asString().equals(role)) chosen = r.asString();
        assertThat(chosen).isNotNull();
        assertError(play(g, g.id(), g.p1(), "call", Map.of("role", role)), 400, "VALIDATION");
        played(g, g.p1(), "call", Map.of("role", chosen));
        assertThat(hand(g, g.id(), g.p1()).get("role").asString()).isEqualTo(chosen);
        assertThat(hand(g, g.id(), g.p2()).get("role").asString()).isEqualTo(chosen);
        assertThat(outOfRole(g, chosen)).isZero();
        played(g, g.p2(), "veto");
        String vetoed = hand(g, g.id(), g.p2()).get("role").asString();
        assertThat(outOfRole(g, vetoed)).isZero();
        // Never the role it vetoes (the one before Call the role, no game played in it, may come back).
        assertThat(vetoed).isNotEqualTo(chosen);
    }

    // ------------------------------------------------------------------ guards

    @Test
    void aWardStopsTheNextCardOnYou() {
        Game g = live();
        give(g, g.p2(), "ward");
        give(g, g.p1(), "steal");
        played(g, g.p2(), "ward");
        List<Long> theirs = heroes(g, g.p2());
        JsonNode r = played(g, g.p1(), "steal");
        assertThat(r.get("state").asString()).isEqualTo("blocked");
        assertThat(heroes(g, g.p2())).isEqualTo(theirs);
        assertThat(heroes(g, g.p1())).hasSize(3);
        assertThat(state(g, g.p1(), "steal").get("ready").asBoolean()).isFalse();
    }

    @Test
    void aCardOnYouWaitsUntilYouLetItGo() {
        Game g = live();
        give(g, g.p1(), "peek");
        give(g, g.p2(), "reroll");
        JsonNode sent = waiting(g, g.p1(), "peek");
        long playId = sent.get("playId").asLong();
        // Nothing has happened yet: no hand to see, and the one who played it can't lock in before the answer.
        assertThat(hand(g, g.id(), g.p1()).get("opponentHeroIds")).isEmpty();
        assertThat(cards(g, g.p1()).get("myPlay").get("state").asString()).isEqualTo("pending");
        assertError(pick(g, g.p1(), heroes(g, g.p1()).get(0)), 409, "WAIT_FOR_ANSWER");
        // The one it's on has nothing to answer with, and it still waits for them (nobody learns who holds what);
        // no other card of theirs meanwhile.
        JsonNode incoming = cards(g, g.p2()).get("incoming");
        assertThat(incoming.get("playId").asLong()).isEqualTo(playId);
        assertThat(incoming.get("answerable")).isEmpty();
        assertThat(state(g, g.p2(), "reroll").get("reason").asString()).isEqualTo("Answer the card played on you first.");
        assertError(letGo(g, playId, g.p1()), 409, "CANT_ANSWER");
        JsonNode through = read(letGo(g, playId, g.p2()));
        assertThat(through.get("state").asString()).isEqualTo("applied");
        assertThat(ids(hand(g, g.id(), g.p1()).get("opponentHeroIds"))).isEqualTo(heroes(g, g.p2()));
        assertThat(cards(g, g.p2()).get("incoming").isNull()).isTrue();
        assertThat(cards(g, g.p2()).get("opponentPlay").get("playId").asLong()).isEqualTo(playId);
        assertError(letGo(g, playId, g.p2()), 409, "CANT_ANSWER");
        assertThat(pick(g, g.p1(), heroes(g, g.p1()).get(0))).hasStatusOk();
    }

    @Test
    void aCardThatAsksForAChoiceAsksOnceItsThrough() {
        Game g = live();
        give(g, g.p1(), "steal");
        apart(g);
        List<Long> mine = heroes(g, g.p1());
        List<Long> theirs = heroes(g, g.p2());
        // Played without choosing: it waits for their answer first.
        long playId = waiting(g, g.p1(), "steal").get("playId").asLong();
        JsonNode through = read(letGo(g, playId, g.p2()));
        assertThat(through.get("state").asString()).isEqualTo("choosing");
        // Let through and not chosen yet: nothing taken, and whoever played it chooses before locking in.
        assertThat(heroes(g, g.p1())).isEqualTo(mine);
        assertThat(heroes(g, g.p2())).isEqualTo(theirs);
        assertThat(cards(g, g.p1()).get("myPlay").get("state").asString()).isEqualTo("choosing");
        assertThat(cards(g, g.p2()).get("incoming").isNull()).isTrue();
        assertError(pick(g, g.p1(), mine.get(0)), 409, "CHOOSE_FIRST");
        assertError(choose(g, playId, g.p2(), Map.of("position", 2)), 409, "CANT_CHOOSE");
        JsonNode done = read(choose(g, playId, g.p1(), Map.of("position", 2)));
        assertThat(done.get("state").asString()).isEqualTo("applied");
        assertThat(heroes(g, g.p1())).hasSize(4).contains(theirs.get(1));
        assertThat(heroes(g, g.p2())).containsExactly(theirs.get(0), theirs.get(2));
        // Whoever lost it still sees it, marked with the card that took it; nobody else's hand says so.
        JsonNode taken = hand(g, g.id(), g.p2()).get("taken");
        assertThat(taken).hasSize(1);
        assertThat(taken.get(0).get("heroId").asLong()).isEqualTo(theirs.get(1));
        assertThat(taken.get(0).get("by").asString()).isEqualTo("steal");
        assertThat(hand(g, g.id(), g.p1()).get("taken")).isEmpty();
        assertError(choose(g, playId, g.p1(), Map.of("position", 1)), 409, "CANT_CHOOSE");
    }

    @Test
    void callTheRoleIsDeclaredAsItIsPlayedAndShownWhileItWaits() {
        Game g = live();
        give(g, g.p1(), "call");
        String role = hand(g, g.id(), g.p1()).get("role").asString();
        String other = null;
        for (JsonNode r : cards(g, g.p1()).get("roles")) if (!r.asString().equals(role)) other = r.asString();
        assertThat(other).isNotNull();
        // No role with it: it isn't played (owner 2026-12-30: you declare first). Nor with the role the game has.
        assertError(play(g, g.id(), g.p1(), "call", Map.of()), 400, "DECLARE_FIRST");
        assertError(play(g, g.id(), g.p1(), "call", Map.of("role", role)), 400, "VALIDATION");
        // Declared, it waits for the other player, who sees the role before answering.
        MvcTestResult sent = play(g, g.id(), g.p1(), "call", Map.of("role", other));
        assertThat(sent).hasStatusOk();
        assertThat(read(sent).get("state").asString()).isEqualTo("pending");
        assertThat(read(sent).get("summary").asString()).endsWith(": " + other + ".");
        long playId = read(sent).get("playId").asLong();
        assertThat(cards(g, g.p2()).get("incoming").get("declared").asString()).isEqualTo(other);
        assertThat(hand(g, g.id(), g.p2()).get("role").asString()).isEqualTo(role);
        // Let through, it does what was declared: nothing is asked afterwards.
        assertThat(read(letGo(g, playId, g.p2())).get("state").asString()).isEqualTo("applied");
        assertThat(hand(g, g.id(), g.p1()).get("role").asString()).isEqualTo(other);
        assertThat(hand(g, g.id(), g.p2()).get("role").asString()).isEqualTo(other);
        // The new hands are of the new role, not the one the game had.
        assertThat(outOfRole(g, other)).isZero();
    }

    @Test
    void aCardOnALockedInPlayerStillWaitsForTheirAnswer() {
        Game g = live();
        give(g, g.p1(), "steal");
        apart(g);
        List<Long> theirs = heroes(g, g.p2());
        assertThat(pick(g, g.p2(), theirs.get(0))).hasStatusOk();
        // They've locked in, and it still waits on them (owner 2026-12-18: locking in doesn't close your cards).
        long playId = waiting(g, g.p1(), "steal").get("playId").asLong();
        assertThat(cards(g, g.p2()).get("incoming").get("playId").asLong()).isEqualTo(playId);
        assertThat(read(letGo(g, playId, g.p2())).get("state").asString()).isEqualTo("choosing");
        // Never their pick: the two they haven't picked are what there is to choose from. Their pick stays.
        JsonNode done = read(choose(g, playId, g.p1(), Map.of("position", 2)));
        assertThat(done.get("state").asString()).isEqualTo("applied");
        assertThat(heroes(g, g.p1())).hasSize(4).contains(theirs.get(2));
        assertThat(hand(g, g.id(), g.p2()).get("pickedHeroId").asLong()).isEqualTo(theirs.get(0));
    }

    @Test
    void aLockedInPlayerCanStillFreezeACardPlayedOnThem() {
        Game g = live();
        give(g, g.p1(), "steal");
        give(g, g.p2(), "freeze");
        apart(g);
        List<Long> theirs = heroes(g, g.p2());
        assertThat(pick(g, g.p2(), theirs.get(0))).hasStatusOk();
        long playId = waiting(g, g.p1(), "steal").get("playId").asLong();
        assertThat(cards(g, g.p2()).get("incoming").get("answerable").get(0).asString()).isEqualTo("freeze");
        String respond = "/v1/me/leagues/" + g.league().id() + "/card-plays/" + playId + "/respond";
        assertThat(postJson(respond, Map.of("key", "freeze"), g.p2().token())).hasStatusOk();
        assertThat(stateOf(playId)).isEqualTo("cancelled");
        assertThat(heroes(g, g.p2())).isEqualTo(theirs);
        assertThat(hand(g, g.id(), g.p2()).get("pickedHeroId").asLong()).isEqualTo(theirs.get(0));
    }

    @Test
    void playingACardAfterLockingInTakesYourLockInBack() {
        Game g = live();
        give(g, g.p1(), "reroll");
        List<Long> before = heroes(g, g.p1());
        assertThat(pick(g, g.p1(), before.get(0))).hasStatusOk();
        assertThat(state(g, g.p1(), "reroll").get("ready").asBoolean()).isTrue();
        assertThat(played(g, g.p1(), "reroll").get("state").asString()).isEqualTo("applied");
        // A new hand, and nothing picked from it yet: you pick again.
        List<Long> after = heroes(g, g.p1());
        assertThat(after).hasSize(3).doesNotContainAnyElementsOf(before);
        assertThat(hand(g, g.id(), g.p1()).get("pickedHeroId").isNull()).isTrue();
        assertThat(pick(g, g.p1(), after.get(1))).hasStatusOk();
    }

    @Test
    void lockingInYourHeroLetsACardOnYouThrough() {
        Game g = live();
        give(g, g.p1(), "peek");
        long playId = waiting(g, g.p1(), "peek").get("playId").asLong();
        assertThat(pick(g, g.p2(), heroes(g, g.p2()).get(0))).hasStatusOk();
        assertThat(stateOf(playId)).isEqualTo("applied");
        assertThat(ids(hand(g, g.id(), g.p1()).get("opponentHeroIds"))).isEqualTo(heroes(g, g.p2()));
    }

    @Test
    void freezeStopsACardPlayedOnYouBeforeItActs() {
        Game g = live();
        give(g, g.p1(), "steal");
        give(g, g.p2(), "freeze");
        apart(g);
        assertError(play(g, g.id(), g.p2(), "freeze", Map.of()), 409, "ANSWER_ONLY");
        List<Long> mine = heroes(g, g.p1());
        List<Long> theirs = heroes(g, g.p2());
        long playId = waiting(g, g.p1(), "steal").get("playId").asLong();
        assertThat(heroes(g, g.p1())).isEqualTo(mine);
        JsonNode incoming = cards(g, g.p2()).get("incoming");
        assertThat(incoming.get("key").asString()).isEqualTo("steal");
        assertThat(incoming.get("playId").asLong()).isEqualTo(playId);
        assertThat(incoming.get("answerable").get(0).asString()).isEqualTo("freeze");
        String respond = "/v1/me/leagues/" + g.league().id() + "/card-plays/" + playId + "/respond";
        assertThat(postJson(respond, Map.of("key", "freeze"), g.p2().token())).hasStatusOk();
        // It never acted: both hands as they were, and the one who played it may pick now.
        assertThat(stateOf(playId)).isEqualTo("cancelled");
        assertThat(heroes(g, g.p1())).isEqualTo(mine);
        assertThat(heroes(g, g.p2())).isEqualTo(theirs);
        assertThat(cards(g, g.p2()).get("incoming").isNull()).isTrue();
        assertError(postJson(respond, Map.of("key", "freeze"), g.p2().token()), 409, "CANT_ANSWER");
        assertError(letGo(g, playId, g.p2()), 409, "CANT_ANSWER");
        assertThat(pick(g, g.p1(), mine.get(0))).hasStatusOk();
    }

    @Test
    void mirrorBouncesAStealBack() {
        Game g = live();
        give(g, g.p1(), "steal");
        give(g, g.p2(), "mirror");
        apart(g);
        List<Long> mine = heroes(g, g.p1());
        waiting(g, g.p1(), "steal");
        long playId = cards(g, g.p2()).get("incoming").get("playId").asLong();
        assertThat(postJson("/v1/me/leagues/" + g.league().id() + "/card-plays/" + playId + "/respond", Map.of("key", "mirror"),
                g.p2().token())).hasStatusOk();
        List<Long> after = heroes(g, g.p1());
        assertThat(after).hasSize(2);
        long bounce = sql.sql("select id from card_plays where response_to = :p").param("p", playId).query(Long.class).single();
        Long lost = mine.stream().filter(h -> !after.contains(h)).findFirst().orElseThrow();
        assertThat(effects(bounce)).containsExactly("card_undone " + g.p1().userId() + " null", "hero_taken " + g.p1().userId() + " " + lost,
                "hero_added " + g.p2().userId() + " " + lost);
        assertThat(mine).containsAll(after);
        assertThat(heroes(g, g.p2())).hasSize(4);
    }

    @Test
    void shieldStartsADefenceOneUpAndRedoReplaysALostGame() {
        Game g = live();
        sql.sql("update tournament_series set wins_needed = 3 where id = :s").param("s", g.id()).update();
        sql.sql("update tournaments set defender_user_id = :u where id = :t").param("u", g.p1().userId()).param("t", g.tournamentId()).update();
        give(g, g.p2(), "shield");
        assertThat(state(g, g.p2(), "shield").get("reason").asString()).isEqualTo("Only at the start of a match where you defend your title.");
        sql.sql("update card_holds set user_id = :u where league_id = :l").param("u", g.p1().userId()).param("l", g.league().id()).update();
        played(g, g.p1(), "shield");
        assertThat(sql.sql("select head_start1 + head_start2 from tournament_series where id = :s").param("s", g.id()).query(Integer.class).single())
                .isEqualTo(1);

        playGame(g, g.p2());
        give(g, g.p2(), "redo");
        assertThat(state(g, g.p2(), "redo").get("reason").asString()).isEqualTo("Only before a round that follows one you lost in this match.");
        sql.sql("update card_holds set user_id = :u where league_id = :l").param("u", g.p1().userId()).param("l", g.league().id()).update();
        assertThat(cards(g, g.p1()).get("game").asInt()).isEqualTo(2);
        played(g, g.p1(), "redo");
        assertThat(cards(g, g.p1()).get("game").asInt()).isEqualTo(1);
        assertThat(heroes(g, g.p1())).hasSize(3);
        assertThat(state(g, g.p1(), "redo").get("reason").asString()).isEqualTo("One card a game.");
    }

    /** The games of this match that count, as "winner" ids in the order they were saved. */
    private List<Long> winners(Game g) {
        return sql.sql("""
                select m.winner_id from tournament_series_matches sm join matches m on m.id = sm.match_id
                where sm.series_id = :s and m.deleted_at is null order by m.id""").param("s", g.id()).query(Long.class).list();
    }

    @Test
    void aWonRedoKeepsTheLossGone() {
        Game g = live();
        sql.sql("update tournament_series set wins_needed = 3 where id = :s").param("s", g.id()).update();
        playGame(g, g.p2());
        give(g, g.p1(), "redo");
        played(g, g.p1(), "redo");
        assertThat(winners(g)).isEmpty();
        // Won this time: the game they lost stays gone, and it's 1–0 their way.
        playGame(g, g.p1());
        assertThat(winners(g)).containsExactly(g.p1().userId());
        assertThat(cards(g, g.p1()).get("game").asInt()).isEqualTo(2);
    }

    @Test
    void aLostRedoCountsTheWipedGameAgain() {
        Game g = live();
        sql.sql("update tournament_series set wins_needed = 3 where id = :s").param("s", g.id()).update();
        playGame(g, g.p2());
        give(g, g.p1(), "redo");
        played(g, g.p1(), "redo");
        assertThat(winners(g)).isEmpty();
        // Lost again (owner 2026-12-18: a double-edged sword): the wiped game is back, so it's 2–0 against them.
        playGame(g, g.p2());
        assertThat(winners(g)).containsExactly(g.p2().userId(), g.p2().userId());
        assertThat(cards(g, g.p1()).get("game").asInt()).isEqualTo(3);
        // The replay taken back (saved wrong): the wiped game is wiped again, and the replay is still to play.
        long replay = sql.sql("""
                select max(m.id) from tournament_series_matches sm join matches m on m.id = sm.match_id
                where sm.series_id = :s and m.deleted_at is null""").param("s", g.id()).query(Long.class).single();
        assertThat(delete("/v1/mlbb/leagues/" + g.league().id() + "/matches/" + replay, g.league().adminToken())).hasStatus2xxSuccessful();
        assertThat(winners(g)).isEmpty();
        assertThat(cards(g, g.p1()).get("game").asInt()).isEqualTo(1);
    }

    @Test
    void aRedoneGameKeepsNoCardInPlay() {
        Game g = live();
        sql.sql("update tournament_series set wins_needed = 2 where id = :s").param("s", g.id()).update();
        give(g, g.p2(), "taunt");
        played(g, g.p2(), "taunt");
        playGame(g, g.p2());
        give(g, g.p1(), "redo");
        played(g, g.p1(), "redo");
        assertThat(cards(g, g.p2()).get("game").asInt()).isEqualTo(1);
        // The wiped game's Taunt is over: p2 doesn't wait or see p1's pick, and may play a card again.
        JsonNode h2 = hand(g, g.id(), g.p2());
        assertThat(h2.get("waitForOpponent").asBoolean()).isFalse();
        assertThat(h2.get("opponentPickId").isNull()).isTrue();
        give(g, g.p2(), "peek");
        assertThat(state(g, g.p2(), "peek").get("ready").asBoolean()).isTrue();
        assertThat(pick(g, g.p2(), heroes(g, g.p2()).get(0))).hasStatusOk();
        // A card spent stays spent.
        assertThat(state(g, g.p2(), "taunt").get("ready").asBoolean()).isFalse();
    }

    @Test
    void yourOpponentSeesEveryCardYouPlayEvenOneOnYourself() {
        Game g = live();
        give(g, g.p1(), "reroll");
        assertThat(cards(g, g.p2()).get("opponentPlay").isNull()).isTrue();
        JsonNode mine = played(g, g.p1(), "reroll");
        // Not played on them, so nothing to answer; but they see it was played, in words anyone may read.
        JsonNode theirs = cards(g, g.p2());
        assertThat(theirs.get("incoming").isNull()).isTrue();
        assertThat(theirs.get("opponentPlay").get("playId").asLong()).isEqualTo(mine.get("playId").asLong());
        assertThat(theirs.get("opponentPlay").get("name").asString()).isEqualTo("Reroll");
        assertThat(theirs.get("opponentPlay").get("summary").asString()).isEqualTo(mine.get("summary").asString());
        // Never about your own card.
        assertThat(cards(g, g.p1()).get("opponentPlay").isNull()).isTrue();
    }

    @Test
    void yourOpponentSeesYouChoosingACardButNeverWhich() {
        Game g = live();
        give(g, g.p1(), "peek");
        give(g, g.p1(), "steal");
        String browsing = seriesPath(g, g.id()) + "/browsing";
        assertThat(cards(g, g.p2()).get("opponentChoosing").isNull()).isTrue();
        assertThat(putJson(browsing, Map.of("open", true), g.p1().token())).hasStatus(204);
        // How many they hold, never which; and never about yourself.
        assertThat(cards(g, g.p2()).get("opponentChoosing").asInt()).isEqualTo(2);
        assertThat(cards(g, g.p1()).get("opponentChoosing").isNull()).isTrue();
        // It lapses unless the app renews it; closing ends it at once.
        clock.advance(java.time.Duration.ofSeconds(21));
        assertThat(cards(g, g.p2()).get("opponentChoosing").isNull()).isTrue();
        assertThat(putJson(browsing, Map.of("open", true), g.p1().token())).hasStatus(204);
        assertThat(putJson(browsing, Map.of("open", false), g.p1().token())).hasStatus(204);
        assertThat(cards(g, g.p2()).get("opponentChoosing").isNull()).isTrue();
        Player outsider = List.of(g.league().a(), g.league().b(), g.league().c()).stream()
                .filter(p -> p != g.p1() && p != g.p2()).findFirst().orElseThrow();
        assertError(putJson(browsing, Map.of("open", true), outsider.token()), 403, "NOT_YOUR_MATCH");
    }

    @Test
    void unbrokenBringsBackACardADefenceStopped() {
        Game g = live();
        give(g, g.p1(), "steal");
        give(g, g.p1(), "unbroken");
        give(g, g.p2(), "ward");
        apart(g);
        long steal = sql.sql("select id from cards where key = 'steal'").query(Long.class).single();
        String base = "/v1/me/leagues/" + g.league().id() + "/cards/unbroken";
        // Nothing of theirs was stopped yet: nothing to bring back.
        assertThat(read(get(base + "/choices", g.p1().token())).get("choices")).isEmpty();
        assertError(postJson(base + "/use", Map.of("choiceId", steal), g.p1().token()), 409, "CANT_PLAY");

        played(g, g.p2(), "ward");
        assertThat(played(g, g.p1(), "steal").get("state").asString()).isEqualTo("blocked");
        JsonNode other = g.all().stream().filter(x -> x != g.series()
                && (x.get("player1Id").asLong() == g.p1().userId() || x.get("player2Id").asLong() == g.p1().userId())).findFirst().orElseThrow();
        // Stopped is still spent.
        assertError(play(g, other.get("id").asLong(), g.p1(), "steal", Map.of()), 409, "CANT_PLAY");
        JsonNode choices = read(get(base + "/choices", g.p1().token())).get("choices");
        assertThat(choices).hasSize(1);
        assertThat(choices.get(0).get("id").asLong()).isEqualTo(steal);
        assertThat(postJson(base + "/use", Map.of("choiceId", steal), g.p1().token())).hasStatusOk();
        assertThat(play(g, other.get("id").asLong(), g.p1(), "steal", Map.of())).hasStatusOk();
        // Once a season, and the card it brought back isn't waiting to be brought back again.
        assertError(postJson(base + "/use", Map.of("choiceId", steal), g.p1().token()), 409, "CANT_PLAY");
    }

    @Test
    void unbrokenNeverBringsBackACardThatDidWhatItDoes() {
        Game g = live();
        give(g, g.p1(), "peek");
        give(g, g.p1(), "unbroken");
        played(g, g.p1(), "peek");
        long peek = sql.sql("select id from cards where key = 'peek'").query(Long.class).single();
        String base = "/v1/me/leagues/" + g.league().id() + "/cards/unbroken";
        assertThat(read(get(base + "/choices", g.p1().token())).get("choices")).isEmpty();
        assertError(postJson(base + "/use", Map.of("choiceId", peek), g.p1().token()), 409, "CANT_PLAY");
    }

    @Test
    void theFeedIsPublicAndNeverNamesAHeroTaken() {
        Game g = live();
        give(g, g.p1(), "steal");
        played(g, g.p1(), "steal");
        JsonNode feed = read(get("/v1/leagues/" + g.league().id() + "/tournaments/" + g.tournamentId() + "/card-plays", null));
        assertThat(feed).hasSize(1);
        assertThat(feed.get(0).get("key").asString()).isEqualTo("steal");
        assertThat(feed.get(0).get("summary").asString()).contains("took a hero from");
    }
}
