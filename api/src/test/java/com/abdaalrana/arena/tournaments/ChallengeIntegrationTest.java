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

import com.abdaalrana.arena.support.IntegrationTest;

/** Challenge: a best of 5 with both titles on the line, played without cards (PLAN.md 3.9; owner 2026-12-18). */
class ChallengeIntegrationTest extends IntegrationTest {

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
        MvcTestResult saved = saveMatch(league, body, league.adminToken(), UUID.randomUUID());
        assertThat(saved).hasStatus(201);
        // History tells a tournament's game from one of the dice: the save and the season's list both say it.
        assertThat(read(saved).get("tournamentId").asLong()).isEqualTo(t);
        long id = read(saved).get("id").asLong();
        for (JsonNode m : bootstrap(league.id()).get("matches")) {
            if (m.get("id").asLong() == id) assertThat(m.get("tournamentId").asLong()).isEqualTo(t);
        }
    }

    private static Player player(League league, long id) {
        for (Player p : List.of(league.a(), league.b(), league.c())) if (p.userId() == id) return p;
        throw new IllegalArgumentException();
    }

    // ------------------------------------------------------------------ the challenge

    private MvcTestResult stake(League league, long t, Player p, long title) {
        return postJson(base(league) + "/tournaments/" + t + "/stake", Map.of("titleId", title), p.token());
    }

    /** The match of a challenge is won by winner, three games to none. */
    private void sweep(League league, long t, Player winner) {
        for (int i = 0; i < 3; i++) playGame(league, t, winner);
    }

    @Test
    void aGameFromTheDiceNamesNoTournament() {
        League league = newLeague();
        assertThat(saveOk(league, league.a()).path("tournamentId").isNumber()).isFalse();
        JsonNode listed = bootstrap(league.id()).get("matches");
        assertThat(listed).hasSize(1);
        assertThat(listed.get(0).path("tournamentId").isNumber()).isFalse();
    }

    @Test
    void aChallengeIsABestOfFiveWithBothTitlesOnTheLine() {
        League league = newLeague();
        long theirs = titled(league, league.a(), "reroll");
        long mine = titled(league, league.b(), "swap");
        give(league, league.b(), "challenge");
        assertThat(options(league, league.b()).get("reason").isNull()).isTrue();
        assertThat(options(league, league.b()).get("choices")).extracting(n -> n.get("id").asLong()).containsExactly(theirs);
        pushes.clear();

        long t = challenged(league, league.b(), theirs);
        JsonNode dto = tournament(league, t);
        assertThat(dto.get("format").asString()).isEqualTo("challenge");
        // One title of their own: nothing for the holder to pick, so it's on at once.
        assertThat(dto.get("status").asString()).isEqualTo("live");
        assertThat(dto.get("defenderUserId").asLong()).isEqualTo(league.a().userId());
        assertThat(dto.get("stake").get("challengerId").asLong()).isEqualTo(league.b().userId());
        assertThat(dto.get("stake").get("titleId").asLong()).isEqualTo(mine);
        assertThat(dto.get("series")).hasSize(1);
        JsonNode s = dto.get("series").get(0);
        assertThat(s.get("winsNeeded").asInt()).isEqualTo(3);
        assertThat(s.get("player1Id").asLong()).isEqualTo(league.b().userId());
        assertThat(s.get("player2Id").asLong()).isEqualTo(league.a().userId());
        // The card is used up: nobody holds it.
        assertThat(cardHolder(league, "challenge")).isNull();
        assertThat(pushes.to(league.a().userId())).extracting("heading").anyMatch(h -> h.toString().contains("challenged you"));
    }

    @Test
    void theHolderPicksWhichOfTheChallengersTitlesTheyPlayFor(@Autowired TournamentService service) {
        League league = newLeague();
        long theirs = titled(league, league.a(), "reroll");
        long one = titled(league, league.b(), "swap");
        long two = titled(league, league.b(), "peek");
        give(league, league.b(), "challenge");
        long t = challenged(league, league.b(), theirs);
        JsonNode dto = tournament(league, t);
        // Waiting for the holder: nothing to play yet.
        assertThat(dto.get("status").asString()).isEqualTo("announced");
        assertThat(dto.get("series")).isEmpty();
        assertThat(dto.get("stake").get("titleId").isNull()).isTrue();
        assertThat(dto.get("stake").get("dueAt").isNull()).isFalse();
        assertThat(dto.get("stake").get("choices")).extracting(n -> n.get("titleId").asLong()).containsExactlyInAnyOrder(one, two);
        // Nobody joins it or starts it; only the holder picks, and only one of those.
        assertError(postJson(base(league) + "/tournaments/" + t + "/join", Map.of(), league.c().token()), 409, "A_CHALLENGE");
        assertError(postJson(base(league) + "/tournaments/" + t + "/start", Map.of(), league.adminToken()), 409, "A_CHALLENGE");
        assertError(stake(league, t, league.b(), one), 403, "NOT_THE_HOLDER");
        assertError(stake(league, t, league.a(), theirs), 400, "NOT_A_CHOICE");
        assertThat(stake(league, t, league.a(), two)).hasStatusOk();
        dto = tournament(league, t);
        assertThat(dto.get("status").asString()).isEqualTo("live");
        assertThat(dto.get("stake").get("titleId").asLong()).isEqualTo(two);
        assertThat(dto.get("series")).hasSize(1);
        assertError(stake(league, t, league.a(), one), 409, "WRONG_STATUS");
        // The day's wait running out later changes nothing.
        service.drawStake(league.id(), t);
        assertThat(tournament(league, t).get("stake").get("titleId").asLong()).isEqualTo(two);
    }

    @Test
    void arenaDrawsTheStakeWhenTheHolderDoesntPickInADay(@Autowired TournamentService service) {
        League league = newLeague();
        long theirs = titled(league, league.a(), "reroll");
        long one = titled(league, league.b(), "swap");
        long two = titled(league, league.b(), "peek");
        give(league, league.b(), "challenge");
        long t = challenged(league, league.b(), theirs);
        clock.advance(Duration.ofHours(25));
        service.drawStake(league.id(), t);
        JsonNode dto = tournament(league, t);
        assertThat(dto.get("status").asString()).isEqualTo("live");
        assertThat(dto.get("stake").get("titleId").asLong()).isIn(one, two);
    }

    /** The one pack p has, scratched: the card's key. */
    private String scratched(League league, Player p, long tournament) {
        JsonNode packs = read(get(me(league) + "/packs", p.token()));
        JsonNode pack = null;
        for (JsonNode x : packs) if (x.get("tournamentId").asLong() == tournament) pack = x;
        assertThat(pack).isNotNull();
        MvcTestResult r = postJson(me(league) + "/packs/" + pack.get("id").asLong() + "/open", Map.of(), p.token());
        assertThat(r).hasStatusOk();
        assertThat(read(r).get("won").asBoolean()).isTrue();
        return read(r).get("card").get("key").asString();
    }

    @Test
    void theChallengeCardsOwnTitleCantGoOnTheLine() {
        League league = newLeague();
        long theirs = titled(league, league.a(), "reroll");
        // The card and the title it belongs to, and nothing else: nothing to put on the line.
        long belt = titled(league, league.b(), "challenge");
        give(league, league.b(), "challenge");
        assertThat(options(league, league.b()).get("reason").asString()).isEqualTo("You need another title to put on the line.");
        assertError(challenge(league, league.b(), theirs), 409, "CANT_PLAY");
        // With another title, that one goes on the line, never the card's own.
        long other = titled(league, league.b(), "swap");
        long t = challenged(league, league.b(), theirs);
        JsonNode dto = tournament(league, t);
        assertThat(dto.get("status").asString()).isEqualTo("live");
        assertThat(dto.get("stake").get("titleId").asLong()).isEqualTo(other).isNotEqualTo(belt);
    }

    @Test
    void theChallengerWinsAndHoldsBothTitles() {
        League league = newLeague();
        long theirs = titled(league, league.a(), "reroll");
        give(league, league.a(), "reroll");
        long mine = titled(league, league.b(), "swap");
        give(league, league.b(), "challenge");
        long t = challenged(league, league.b(), theirs);
        sweep(league, t, league.b());
        assertThat(tournament(league, t).get("status").asString()).isEqualTo("finished");
        assertThat(titleHolder(league, theirs)).isEqualTo(league.b().userId());
        assertThat(titleHolder(league, mine)).isEqualTo(league.b().userId());
        // The title's power card goes with it (owner 2026-12-18): a pack for the winner, and a has lost the card.
        assertThat(cardHolder(league, "reroll")).isEqualTo(league.a().userId());
        assertThat(scratched(league, league.b(), t)).isEqualTo("reroll");
        assertThat(cardHolder(league, "reroll")).isEqualTo(league.b().userId());
        // The result stands: there is no rematch any more.
        assertThat(get(me(league) + "/rematches", league.a().token())).hasStatus(404);
    }

    @Test
    void theChallengerLosesAndTheirTitleGoesToTheHolder() {
        League league = newLeague();
        long theirs = titled(league, league.a(), "reroll");
        long mine = titled(league, league.b(), "swap");
        give(league, league.b(), "challenge");
        long t = challenged(league, league.b(), theirs);
        pushes.clear();
        sweep(league, t, league.a());
        assertThat(tournament(league, t).get("status").asString()).isEqualTo("finished");
        assertThat(titleHolder(league, theirs)).isEqualTo(league.a().userId());
        assertThat(titleHolder(league, mine)).isEqualTo(league.a().userId());
        assertThat(pushes.to(league.b().userId())).extracting("heading").anyMatch(h -> h.toString().contains("from you"));
        // The holder who wins takes the challenger's title with its power card: that's what they play for.
        assertThat(scratched(league, league.a(), t)).isEqualTo("swap");
        assertThat(cardHolder(league, "swap")).isEqualTo(league.a().userId());
    }

    @Test
    void noTitleNoChallengeAndOnlyWithTheCardForSomeoneElsesTitle() {
        League league = newLeague();
        long theirs = titled(league, league.a(), "reroll");
        assertError(challenge(league, league.c(), theirs), 409, "NOT_YOUR_CARD");
        // The card, but no title of their own to put on the line.
        give(league, league.c(), "challenge");
        assertThat(options(league, league.c()).get("reason").asString()).isEqualTo("You need another title to put on the line.");
        assertError(challenge(league, league.c(), theirs), 409, "CANT_PLAY");
        give(league, league.a(), "challenge");
        assertError(challenge(league, league.a(), theirs), 400, "YOUR_TITLE");
        long unheld = sql.sql("select title_id from cards where key = 'peek'").query(Long.class).single();
        assertError(challenge(league, league.a(), unheld), 400, "NOT_HELD");
    }

    @Test
    void aChallengeRunsBesideAnOpenTournamentButNotForATitleInPlay() {
        League league = newLeague();
        long theirs = titled(league, league.a(), "reroll");
        long other = titled(league, league.a(), "peek");
        titled(league, league.b(), "swap");
        give(league, league.b(), "challenge");
        // A tournament is open, for one of a's titles.
        long open = announceTournament(league, null);
        sql.sql("update tournaments set title_id = :title where id = :t").param("title", other).param("t", open).update();
        // That title is being played for already; the other one isn't.
        assertThat(options(league, league.b()).get("choices")).extracting(n -> n.get("id").asLong()).containsExactly(theirs);
        assertError(challenge(league, league.b(), other), 409, "TITLE_IN_PLAY");
        long t = challenged(league, league.b(), theirs);
        assertThat(tournament(league, t).get("status").asString()).isEqualTo("live");
        assertThat(tournament(league, open).get("status").asString()).isEqualTo("announced");
        // One Challenge at a time for a player.
        give(league, league.a(), "challenge");
        assertThat(options(league, league.a()).get("reason").asString()).isEqualTo("You're in a Challenge already.");
    }

    @Test
    void aChallengeIsPlayedWithoutCards() {
        League league = newLeague();
        long theirs = titled(league, league.a(), "reroll");
        titled(league, league.b(), "swap");
        give(league, league.b(), "challenge");
        give(league, league.b(), "peek");
        long t = challenged(league, league.b(), theirs);
        long series = tournament(league, t).get("series").get(0).get("id").asLong();
        JsonNode cards = read(get(me(league) + "/series/" + series + "/cards", league.b().token()));
        assertThat(cards.get("mine")).isNotEmpty().allSatisfy(c -> {
            assertThat(c.get("ready").asBoolean()).isFalse();
            assertThat(c.get("reason").asString()).isEqualTo("A Challenge is played without cards.");
        });
        assertError(postJson(me(league) + "/series/" + series + "/cards/peek/play", Map.of(), league.b().token()), 409, "CANT_PLAY");
    }

    @Test
    void aCancelledChallengeGivesTheCardBack() {
        League league = newLeague();
        long theirs = titled(league, league.a(), "reroll");
        long mine = titled(league, league.b(), "swap");
        give(league, league.b(), "challenge");
        long t = challenged(league, league.b(), theirs);
        assertThat(cardHolder(league, "challenge")).isNull();
        assertThat(postJson(base(league) + "/tournaments/" + t + "/cancel", Map.of(), league.adminToken())).hasStatusOk();
        assertThat(cardHolder(league, "challenge")).isEqualTo(league.b().userId());
        assertThat(options(league, league.b()).get("reason").isNull()).isTrue();
        assertThat(titleHolder(league, theirs)).isEqualTo(league.a().userId());
        assertThat(titleHolder(league, mine)).isEqualTo(league.b().userId());
    }

    @Test
    void challengesDontTakeATurnBetweenTitleFightsAndNewTitles() {
        League league = newLeague();
        titled(league, league.c(), "swap"); // held from before, so there's a title to fight for
        long spare = titled(league, league.b(), "peek");
        long title = titled(league, league.a(), "reroll"); // the third new title: a fight is next
        assertThat(read(get(base(league) + "/tournaments/next", null)).get("kind").asString()).isEqualTo("fight");
        give(league, league.c(), "challenge");
        long t = challenged(league, league.c(), title);
        // Both titles in the Challenge are taken, so the fight to come is for the one that's left.
        JsonNode next = read(get(base(league) + "/tournaments/next", null));
        assertThat(next.get("titleId").asLong()).isEqualTo(spare);
        assertThat(next.get("defenderUserId").asLong()).isEqualTo(league.b().userId());
        sweep(league, t, league.a());
        assertThat(read(get(base(league) + "/tournaments/next", null)).get("kind").asString()).isEqualTo("fight");
    }
}
