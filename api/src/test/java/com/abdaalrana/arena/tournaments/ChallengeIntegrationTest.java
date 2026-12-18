package com.abdaalrana.arena.tournaments;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.leagues.SeasonEnds;
import com.abdaalrana.arena.support.IntegrationTest;

/** Challenge and the rematch after it (PLAN.md 3.9, phase 5; owner decisions 2026-12-18). */
class ChallengeIntegrationTest extends IntegrationTest {

    @Autowired
    private SeasonEnds ends;

    // ------------------------------------------------------------------ helpers

    /** holder wins a tournament for the title that carries cardKey's card; returns the title's id. */
    private long titled(League league, Player holder, String cardKey) {
        long title = sql.sql("select title_id from cards where key = :k").param("k", cardKey).query(Long.class).single();
        long t = announceTournament(league, "round_robin");
        sql.sql("update tournaments set title_id = :title, card_on_line = null where id = :t").param("title", title).param("t", t).update();
        Player other = holder == league.c() ? league.b() : league.c();
        for (Player p : List.of(holder, other)) {
            assertThat(postJson(base(league) + "/tournaments/" + t + "/join", Map.of(), p.token())).hasStatusOk();
        }
        assertThat(postJson(base(league) + "/tournaments/" + t + "/start", Map.of(), league.adminToken())).hasStatusOk();
        assertThat(postJson(base(league) + "/tournaments/" + t + "/crown", Map.of("championId", holder.userId()), league.adminToken()))
                .hasStatusOk();
        return title;
    }

    private static String base(League league) {
        return "/v1/leagues/" + league.id();
    }

    private static String me(League league) {
        return "/v1/me/leagues/" + league.id();
    }

    /** p holds the card (from whoever held it). */
    private void give(League league, Player p, String key) {
        sql.sql("update card_holds set until = :at where league_id = :l and until is null and card_id = (select id from cards where key = :k)")
                .param("at", Timestamp.from(clock.instant())).param("l", league.id()).param("k", key).update();
        sql.sql("insert into card_holds (league_id, card_id, user_id, since) select :l, id, :u, :at from cards where key = :k")
                .param("l", league.id()).param("u", p.userId()).param("k", key).param("at", Timestamp.from(clock.instant())).update();
    }

    private Long cardHolder(League league, String key) {
        return sql.sql("""
                select h.user_id from card_holds h join cards c on c.id = h.card_id
                where h.league_id = :l and c.key = :k and h.until is null""")
                .param("l", league.id()).param("k", key).query(Long.class).optional().orElse(null);
    }

    private Long titleHolder(League league, long title) {
        return sql.sql("select user_id from title_holds where league_id = :l and title_id = :t and until is null")
                .param("l", league.id()).param("t", title).query(Long.class).optional().orElse(null);
    }

    private MvcTestResult challenge(League league, Player p, long title) {
        return postJson(me(league) + "/cards/challenge/use", Map.of("choiceId", title), p.token());
    }

    private long challenged(League league, Player p, long title) {
        MvcTestResult r = challenge(league, p, title);
        assertThat(r).hasStatusOk();
        return read(r).get("tournamentId").asLong();
    }

    /** Challenge's choices: the titles you can challenge for, or why not (only yours). */
    private JsonNode options(League league, Player p) {
        MvcTestResult r = get(me(league) + "/cards/challenge/choices", p.token());
        assertThat(r).hasStatusOk();
        return read(r);
    }

    /** Your rematches (only yours). */
    private JsonNode rematches(League league, Player p) {
        MvcTestResult r = get(me(league) + "/rematches", p.token());
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private JsonNode tournament(League league, long t) {
        MvcTestResult r = get(base(league) + "/tournaments/" + t, null);
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private List<Long> hand(League league, long series, Player p) {
        MvcTestResult r = get("/v1/mlbb/leagues/" + league.id() + "/series/" + series + "/hand", p.token());
        assertThat(r).hasStatusOk();
        List<Long> out = new ArrayList<>();
        read(r).get("heroIds").forEach(n -> out.add(n.asLong()));
        return out;
    }

    /** Both pick and the game is saved, won by winner. */
    private void playGame(League league, long t, Player winner) {
        JsonNode s = tournament(league, t).get("series").get(0);
        long series = s.get("id").asLong();
        Player p1 = player(league, s.get("player1Id").asLong());
        Player p2 = player(league, s.get("player2Id").asLong());
        long h1 = hand(league, series, p1).get(0);
        long h2 = hand(league, series, p2).stream().filter(h -> h != h1).findFirst().orElseThrow();
        for (Object[] pick : List.of(new Object[] {p1, h1}, new Object[] {p2, h2})) {
            assertThat(postJson("/v1/mlbb/leagues/" + league.id() + "/series/" + series + "/hand/pick", Map.of("heroId", pick[1]),
                    ((Player) pick[0]).token())).hasStatusOk();
        }
        String role = read(get("/v1/mlbb/leagues/" + league.id() + "/series/" + series + "/hand", p1.token())).get("role").asString();
        Map<String, Object> body = new HashMap<>();
        body.put("role", role);
        body.put("player1Id", p1.userId());
        body.put("player2Id", p2.userId());
        body.put("character1Id", h1);
        body.put("character2Id", h2);
        body.put("winnerId", winner.userId());
        body.put("score1", 3);
        body.put("score2", 1);
        body.put("seriesId", series);
        assertThat(saveMatch(league, body, league.adminToken(), UUID.randomUUID())).hasStatus(201);
    }

    private static Player player(League league, long id) {
        for (Player p : List.of(league.a(), league.b(), league.c())) if (p.userId() == id) return p;
        throw new IllegalArgumentException();
    }

    private long rematchId(League league, Player p) {
        JsonNode r = rematches(league, p).get("rematches");
        assertThat(r).hasSize(1);
        return r.get(0).get("id").asLong();
    }

    private long rematch(League league, Player p) {
        MvcTestResult r = postJson(me(league) + "/rematches/" + rematchId(league, p), Map.of(), p.token());
        assertThat(r).hasStatusOk();
        return read(r).get("id").asLong();
    }

    // ------------------------------------------------------------------ the challenge

    @Test
    void aChallengeIsALiveBestOfThreeAgainstTheHolder() {
        League league = newLeague();
        long title = titled(league, league.a(), "reroll");
        give(league, league.b(), "challenge");
        assertThat(options(league, league.b()).get("reason").isNull()).isTrue();
        assertThat(options(league, league.b()).get("choices")).extracting(n -> n.get("id").asLong()).contains(title);
        pushes.clear();

        long t = challenged(league, league.b(), title);
        JsonNode dto = tournament(league, t);
        assertThat(dto.get("format").asString()).isEqualTo("challenge");
        assertThat(dto.get("status").asString()).isEqualTo("live");
        assertThat(dto.get("defenderUserId").asLong()).isEqualTo(league.a().userId());
        assertThat(dto.get("cardOnLine").isNull()).isTrue();
        assertThat(dto.get("series")).hasSize(1);
        JsonNode s = dto.get("series").get(0);
        assertThat(s.get("winsNeeded").asInt()).isEqualTo(2);
        assertThat(s.get("player1Id").asLong()).isEqualTo(league.b().userId());
        assertThat(s.get("player2Id").asLong()).isEqualTo(league.a().userId());
        assertThat(read(get(base(league) + "/tournaments/" + t + "/card-plays", null))).extracting(n -> n.get("key").asString())
                .containsExactly("challenge");
        assertThat(pushes.to(league.a().userId())).extracting("heading").anyMatch(h -> h.toString().contains("challenged you"));
        assertThat(options(league, league.b()).get("reason").asString()).isEqualTo("Wait until the tournament is over.");
    }

    @Test
    void onlyWithTheCardForSomeoneElsesTitleAndNoTournamentOpen() {
        League league = newLeague();
        long title = titled(league, league.a(), "reroll");
        assertError(challenge(league, league.c(), title), 409, "NOT_YOUR_CARD");
        give(league, league.a(), "challenge");
        assertError(challenge(league, league.a(), title), 400, "YOUR_TITLE");
        long unheld = sql.sql("select title_id from cards where key = 'peek'").query(Long.class).single();
        assertError(challenge(league, league.a(), unheld), 400, "NOT_HELD");
        give(league, league.b(), "challenge");
        announceTournament(league, null);
        assertError(challenge(league, league.b(), title), 409, "CANT_PLAY");
    }

    @Test
    void onceASeasonButACancelledOneDoesntCount() {
        League league = newLeague();
        long title = titled(league, league.a(), "reroll");
        give(league, league.b(), "challenge");
        long t = challenged(league, league.b(), title);
        assertThat(postJson(base(league) + "/tournaments/" + t + "/cancel", Map.of(), league.adminToken())).hasStatusOk();
        assertThat(options(league, league.b()).get("reason").isNull()).isTrue();

        long again = challenged(league, league.b(), title);
        playGame(league, again, league.a());
        playGame(league, again, league.a());
        assertThat(tournament(league, again).get("status").asString()).isEqualTo("finished");
        assertThat(titleHolder(league, title)).isEqualTo(league.a().userId());
        assertThat(rematches(league, league.a()).get("rematches")).isEmpty(); // defended: nothing to win back
        assertError(challenge(league, league.b(), title), 409, "CANT_PLAY");
        assertThat(options(league, league.b()).get("reason").asString()).isEqualTo("Used this season.");
    }

    @Test
    void challengesDontTakeATurnBetweenTitleFightsAndNewTitles() {
        League league = newLeague();
        titled(league, league.c(), "swap"); // held from before, so a fight is due after the next new title
        long title = titled(league, league.a(), "reroll"); // a new title: a fight is next
        assertThat(read(get(base(league) + "/tournaments/next", null)).get("kind").asString()).isEqualTo("fight");
        give(league, league.b(), "challenge");
        long t = challenged(league, league.b(), title);
        playGame(league, t, league.a());
        playGame(league, t, league.a());
        assertThat(read(get(base(league) + "/tournaments/next", null)).get("kind").asString()).isEqualTo("fight");
    }

    // ------------------------------------------------------------------ the rematch

    /** a holds the title and its card; b takes the title with Challenge. Returns the title. */
    private long takenFromA(League league) {
        long title = titled(league, league.a(), "reroll");
        give(league, league.a(), "reroll");
        give(league, league.b(), "challenge");
        long t = challenged(league, league.b(), title);
        pushes.clear();
        playGame(league, t, league.b());
        playGame(league, t, league.b());
        return title;
    }

    @Test
    void theTitleMovesTheCardStaysAndTheOldHolderGetsARematch() {
        League league = newLeague();
        long title = takenFromA(league);
        assertThat(titleHolder(league, title)).isEqualTo(league.b().userId());
        assertThat(cardHolder(league, "reroll")).isEqualTo(league.a().userId());
        JsonNode r = rematches(league, league.a()).get("rematches");
        assertThat(r).hasSize(1);
        assertThat(r.get(0).get("holderId").asLong()).isEqualTo(league.b().userId());
        assertThat(pushes.to(league.a().userId())).extracting("body").anyMatch(b -> b.toString().contains("rematch"));
        assertThat(rematches(league, league.c()).get("rematches")).isEmpty();
    }

    @Test
    void winItBackAndTheCardStays() {
        League league = newLeague();
        long title = takenFromA(league);
        long t = rematch(league, league.a());
        JsonNode dto = tournament(league, t);
        assertThat(dto.get("format").asString()).isEqualTo("challenge");
        assertThat(dto.get("defenderUserId").asLong()).isEqualTo(league.b().userId());
        assertThat(rematches(league, league.a()).get("rematches")).isEmpty();
        playGame(league, t, league.a());
        playGame(league, t, league.b());
        playGame(league, t, league.a());
        assertThat(titleHolder(league, title)).isEqualTo(league.a().userId());
        assertThat(cardHolder(league, "reroll")).isEqualTo(league.a().userId());
        assertThat(rematches(league, league.b()).get("rematches")).isEmpty(); // a rematch brings no rematch
    }

    @Test
    void loseTheRematchAndOnlyTheTitleIsGone() {
        League league = newLeague();
        long title = takenFromA(league);
        long t = rematch(league, league.a());
        pushes.clear();
        playGame(league, t, league.b());
        playGame(league, t, league.b());
        assertThat(titleHolder(league, title)).isEqualTo(league.b().userId());
        // Cards come from packs: the card stays where it was.
        assertThat(cardHolder(league, "reroll")).isEqualTo(league.a().userId());
        assertThat(pushes.to(league.b().userId())).extracting("heading").doesNotContain("Reroll is yours");
    }

    @Test
    void noRematchByTheSeasonsEndAndTheCardStillStays() {
        League league = newLeague();
        takenFromA(league);
        sql.sql("update seasons set ends_at = :at where league_id = :l and is_current")
                .param("at", Timestamp.from(clock.instant().minus(Duration.ofMinutes(1)))).param("l", league.id()).update();
        assertThat(ends.check(league.id())).isTrue();
        assertThat(cardHolder(league, "reroll")).isEqualTo(league.a().userId());
        assertThat(rematches(league, league.a()).get("rematches")).isEmpty();
    }

    @Test
    void aRematchWithoutTheCardAndACancelledRematchCanBeCalledAgain() {
        League league = newLeague();
        long title = titled(league, league.a(), "reroll");
        give(league, league.c(), "reroll"); // someone else holds the card
        give(league, league.b(), "challenge");
        long t = challenged(league, league.b(), title);
        playGame(league, t, league.b());
        playGame(league, t, league.b());
        long rematch = rematch(league, league.a());
        assertThat(postJson(base(league) + "/tournaments/" + rematch + "/cancel", Map.of(), league.adminToken())).hasStatusOk();
        assertThat(rematches(league, league.a()).get("rematches")).hasSize(1);

        sql.sql("update seasons set ends_at = :at where league_id = :l and is_current")
                .param("at", Timestamp.from(clock.instant().minus(Duration.ofMinutes(1)))).param("l", league.id()).update();
        assertThat(ends.check(league.id())).isTrue();
        assertThat(cardHolder(league, "reroll")).isEqualTo(league.c().userId());
    }
}
