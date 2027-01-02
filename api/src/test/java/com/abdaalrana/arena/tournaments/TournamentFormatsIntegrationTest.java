package com.abdaalrana.arena.tournaments;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;

class TournamentFormatsIntegrationTest extends IntegrationTest {

    private static String base(League league) {
        return "/v1/leagues/" + league.id() + "/tournaments";
    }

    /** Announces the format with a, b and c in (in that order), and starts it. */
    private JsonNode startWithThree(League league, String format) {
        long id = announceTournament(league, format);
        for (Player p : List.of(league.a(), league.b(), league.c())) {
            assertThat(postJson(base(league) + "/" + id + "/join", Map.of(), p.token())).hasStatusOk();
        }
        MvcTestResult started = postJson(base(league) + "/" + id + "/start", Map.of(), league.adminToken());
        assertThat(started).hasStatusOk();
        return read(started);
    }

    private JsonNode tournament(League league, long id) {
        MvcTestResult r = get(base(league) + "/" + id, null);
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private static List<JsonNode> series(JsonNode t, String stage) {
        List<JsonNode> out = new ArrayList<>();
        t.get("series").forEach(s -> {
            if (stage == null || s.get("stage").asString().equals(stage)) out.add(s);
        });
        return out;
    }

    /** A valid match for the series: each side plays the first hero of their hand. */
    private Map<String, Object> body(League league, JsonNode s, long winner) {
        Map<String, Object> b = new HashMap<>();
        b.put("role", s.get("role").asString());
        b.put("player1Id", s.get("player1Id").asLong());
        b.put("player2Id", s.get("player2Id").asLong());
        if (!s.get("player1Id").isNull() && !s.get("player2Id").isNull()) {
            b.put("character1Id", lockedHero(league, s, s.get("player1Id").asLong()));
            b.put("character2Id", lockedHero(league, s, s.get("player2Id").asLong()));
        } else {
            b.put("character1Id", league.hero("Brody"));
            b.put("character2Id", league.hero("Layla"));
        }
        b.put("winnerId", winner);
        b.put("score1", 3);
        b.put("score2", 1);
        b.put("seriesId", s.get("id").asLong());
        return b;
    }

    /** This player's pick for the series: the first hero of their hand, picked as them if they haven't. */
    private long lockedHero(League league, JsonNode s, long playerId) {
        String path = "/v1/mlbb/leagues/" + league.id() + "/series/" + s.get("id").asLong() + "/hand";
        String token = java.util.stream.Stream.of(league.a(), league.b(), league.c()).filter(p -> p.userId() == playerId)
                .findFirst().orElseThrow().token();
        JsonNode hand = read(get(path, token));
        if (hand.get("pickedHeroId") != null && !hand.get("pickedHeroId").isNull()) return hand.get("pickedHeroId").asLong();
        long hero = hand.get("heroIds").get(0).asLong();
        assertThat(postJson(path + "/pick", Map.of("heroId", hero), token)).hasStatusOk();
        return hero;
    }

    /** The next game of the series, as it stands now (every game is its own round: its role changes). */
    private MvcTestResult play(League league, JsonNode s, long winner) {
        return saveMatch(league, body(league, fresh(league, s), winner), league.adminToken(), UUID.randomUUID());
    }

    /** The series as the league's tournaments show it now. */
    private JsonNode fresh(League league, JsonNode s) {
        long id = s.get("id").asLong();
        for (JsonNode t : read(get(base(league), null))) {
            for (JsonNode x : t.get("series")) if (x.get("id").asLong() == id) return x;
        }
        throw new IllegalStateException("no series " + id);
    }

    private long playOk(League league, JsonNode s, long winner) {
        MvcTestResult r = play(league, s, winner);
        assertThat(r).hasStatus(201);
        return read(r).get("id").asLong();
    }

    @Test
    void theListShowsEachTournamentJustAsFetchingItAloneDoes() {
        League league = newLeague();
        // An empty cancelled one, a finished round robin with every match played, a live climb part way.
        long empty = announceTournament(league, null);
        assertThat(postJson(base(league) + "/" + empty + "/cancel", Map.of(), league.adminToken())).hasStatusOk();
        long a = league.a().userId();
        for (JsonNode s : series(startWithThree(league, "round_robin"), "round_robin")) {
            boolean hasA = s.get("player1Id").asLong() == a || s.get("player2Id").asLong() == a;
            playOk(league, s, hasA ? a : league.b().userId());
        }
        JsonNode climb = startWithThree(league, "climb");
        JsonNode first = series(climb, "qualifier").get(0);
        playOk(league, first, first.get("player1Id").asLong());

        MvcTestResult list = get(base(league), null);
        assertThat(list).hasStatusOk();
        JsonNode all = read(list);
        assertThat(all.size()).isEqualTo(3);
        for (JsonNode t : all) assertThat(t).isEqualTo(tournament(league, t.get("id").asLong()));
        assertThat(all.get(0).get("status").asString()).isEqualTo("live");
        assertThat(all.get(1).get("status").asString()).isEqualTo("finished");
        assertThat(all.get(2).get("status").asString()).isEqualTo("cancelled");
        // Nothing crossed over between them.
        assertThat(series(all.get(1), null)).hasSize(9).allSatisfy(s -> assertThat(s.get("matchIds").size()).isEqualTo(1));
        assertThat(series(all.get(0), null).stream().mapToInt(s -> s.get("matchIds").size()).sum()).isEqualTo(1);
        assertThat(all.get(0).get("entries").size()).isEqualTo(3);
        assertThat(all.get(2).get("entries").size()).isZero();
        assertThat(all.get(2).get("series").size()).isZero();
    }

    @Test
    void roundRobinWithThreeIsThreeTimesThroughAndMostWinsTakesTheTitle() {
        League league = newLeague();
        JsonNode t = startWithThree(league, "round_robin");
        long id = t.get("id").asLong();
        List<JsonNode> games = series(t, "round_robin");
        assertThat(games).hasSize(9);
        assertThat(games).allSatisfy(s -> {
            assertThat(s.get("role").isNull()).isFalse();
            assertThat(s.get("winsNeeded").asInt()).isEqualTo(1);
        });
        // a wins every game a plays; b beats c.
        long a = league.a().userId();
        for (JsonNode s : games) {
            boolean hasA = s.get("player1Id").asLong() == a || s.get("player2Id").asLong() == a;
            long winner = hasA ? a : league.b().userId();
            playOk(league, s, winner);
        }
        JsonNode done = tournament(league, id);
        assertThat(done.get("status").asString()).isEqualTo("finished");
        assertThat(done.get("championUserId").asLong()).isEqualTo(a);
        assertThat(read(get("/v1/leagues/" + league.id() + "/titles", null)).get(0).get("userId").asLong()).isEqualTo(a);
    }

    /** The roles of a stage's series, round by round. */
    private static Map<Integer, List<String>> rolesByRound(JsonNode t, String stage) {
        Map<Integer, List<String>> out = new java.util.TreeMap<>();
        for (JsonNode s : series(t, stage)) out.computeIfAbsent(s.get("round").asInt(), r -> new ArrayList<>()).add(s.get("role").asString());
        return out;
    }

    @Test
    void aRoleBelongsToAMatchNotToARound() {
        // Owner 2026-12-27: in round 1 you can meet one player as Fighter and the other as Mage.
        League league = newLeague();
        Map<Integer, List<String>> rounds = rolesByRound(startWithThree(league, "round_robin"), "round_robin");
        assertThat(rounds).hasSize(3);
        // Three matches a round, three different roles.
        for (List<String> roles : rounds.values()) assertThat(roles).hasSize(3).doesNotHaveDuplicates();
        // No role comes back before all six have had a turn: rounds 1 and 2 use each once.
        List<String> firstSix = new ArrayList<>(rounds.get(1));
        firstSix.addAll(rounds.get(2));
        assertThat(firstSix).doesNotHaveDuplicates();

        // The same in the other formats' everyone-plays-everyone stages.
        assertThat(rolesByRound(startWithThree(newLeague(), "climb"), "qualifier").get(1)).hasSize(3).doesNotHaveDuplicates();
        assertThat(rolesByRound(startWithThree(newLeague(), "double_elim"), "group").get(1)).hasSize(3).doesNotHaveDuplicates();
    }

    @Test
    void aTieAtTheTopOfARoundRobinGetsADecider() {
        League league = newLeague();
        JsonNode t = startWithThree(league, "round_robin");
        long id = t.get("id").asLong();
        // A circle every pass: a beats b, b beats c, c beats a. Everyone ends on 3 wins.
        Map<String, Long> beats = Map.of(league.a().userId() + "-" + league.b().userId(), league.a().userId(),
                league.b().userId() + "-" + league.c().userId(), league.b().userId(),
                league.c().userId() + "-" + league.a().userId(), league.c().userId());
        for (JsonNode s : series(t, "round_robin")) {
            long p1 = s.get("player1Id").asLong();
            long p2 = s.get("player2Id").asLong();
            Long w = beats.get(p1 + "-" + p2);
            playOk(league, s, w != null ? w : beats.get(p2 + "-" + p1));
        }
        JsonNode now = tournament(league, id);
        assertThat(now.get("status").asString()).isEqualTo("live");
        List<JsonNode> decider = series(now, "decider");
        assertThat(decider).hasSize(1);
        // Level on wins and on kills: the last two to win, b (who beat c last) then c.
        assertThat(List.of(decider.get(0).get("player1Id").asLong(), decider.get(0).get("player2Id").asLong()))
                .containsExactly(league.b().userId(), league.c().userId());
        playOk(league, decider.get(0), league.b().userId());
        JsonNode done = tournament(league, id);
        assertThat(done.get("championUserId").asLong()).isEqualTo(league.b().userId());
    }

    @Test
    void theClimbSeedsTheLadderAndSeedOneStartsTheBestOfFiveFinalAGameUp() {
        League league = newLeague();
        JsonNode t = startWithThree(league, "climb");
        long id = t.get("id").asLong();
        List<JsonNode> qualifier = series(t, "qualifier");
        List<JsonNode> rungs = series(t, "climb");
        assertThat(qualifier).hasSize(6);
        assertThat(rungs).hasSize(2);
        assertThat(rungs.get(0).get("player1Id").isNull()).isTrue();
        assertThat(rungs.get(1).get("headStart2").asInt()).isEqualTo(1);

        // A rung can't be played before the qualifier is done.
        Map<String, Object> early = body(league, qualifier.get(0), league.a().userId());
        early.put("seriesId", rungs.get(0).get("id").asLong());
        assertError(saveMatch(league, early, league.adminToken(), UUID.randomUUID()), 409, "SERIES_NOT_READY");

        // Qualifier: c wins all, a beats b. Seeds: c, a, b.
        long a = league.a().userId();
        long b = league.b().userId();
        long c = league.c().userId();
        long lastQualifier = 0;
        for (JsonNode s : qualifier) {
            boolean hasC = s.get("player1Id").asLong() == c || s.get("player2Id").asLong() == c;
            lastQualifier = playOk(league, s, hasC ? c : a);
        }
        JsonNode seeded = tournament(league, id);
        JsonNode rung1 = series(seeded, "climb").get(0);
        assertThat(rung1.get("player1Id").asLong()).isEqualTo(b); // seed 3 climbs
        assertThat(rung1.get("player2Id").asLong()).isEqualTo(a); // seed 2

        // Best of 3: b climbs past a, 2-1.
        playOk(league, rung1, b);
        long rungMatch = playOk(league, rung1, a);
        // A qualifier result can't change now that the ladder has been played on.
        assertError(delete("/v1/mlbb/leagues/" + league.id() + "/matches/" + lastQualifier, league.adminToken()), 409,
                "LATER_TOURNAMENT_MATCHES");
        // Players of a tournament match never change.
        assertError(patchJson("/v1/mlbb/leagues/" + league.id() + "/matches/" + rungMatch, Map.of("player1Id", c), league.adminToken()),
                409, "TOURNAMENT_MATCH");
        playOk(league, rung1, b);

        JsonNode top = series(tournament(league, id), "climb").get(1);
        assertThat(top.get("player1Id").asLong()).isEqualTo(b);
        assertThat(top.get("player2Id").asLong()).isEqualTo(c);
        assertThat(top.get("wins2").asInt()).isEqualTo(1); // the head start
        // A decided series takes no more games (nor picks for one).
        Map<String, Object> late = new HashMap<>();
        late.put("role", fresh(league, rung1).get("role").asString());
        late.put("player1Id", b);
        late.put("player2Id", a);
        late.put("character1Id", league.hero("Brody"));
        late.put("character2Id", league.hero("Layla"));
        late.put("winnerId", b);
        late.put("score1", 3);
        late.put("score2", 1);
        late.put("seriesId", rung1.get("id").asLong());
        assertError(saveMatch(league, late, league.adminToken(), UUID.randomUUID()), 409, "SERIES_DECIDED");

        // The final is best of 5 (first to 3): two more wins for seed 1 is the title.
        assertThat(top.get("winsNeeded").asInt()).isEqualTo(3);
        playOk(league, top, c);
        assertThat(tournament(league, id).get("status").asString()).isEqualTo("live");
        long finalMatch = playOk(league, top, c);
        JsonNode done = tournament(league, id);
        assertThat(done.get("status").asString()).isEqualTo("finished");
        assertThat(done.get("championUserId").asLong()).isEqualTo(c);
        // The tournament is over: the deciding match stays.
        assertError(delete("/v1/mlbb/leagues/" + league.id() + "/matches/" + finalMatch, league.adminToken()), 409, "TOURNAMENT_OVER");
    }

    @Test
    void levelSeedsAreSplitByKillsAndStaySetOnceTheLadderIsPlayed() {
        League league = newLeague();
        JsonNode t = startWithThree(league, "climb");
        long id = t.get("id").asLong();
        long a = league.a().userId();
        long b = league.b().userId();
        long c = league.c().userId();
        // Every pair goes 1-1, so all are level on wins and head-to-head. The kills each wins by: c 9, b 5, a 2.
        Map<Long, Integer> by = Map.of(a, 2, b, 5, c, 9);
        Map<String, Integer> met = new HashMap<>();
        long aWin = 0;
        for (JsonNode s : series(t, "qualifier")) {
            long p1 = s.get("player1Id").asLong();
            long p2 = s.get("player2Id").asLong();
            boolean firstMeeting = met.merge(Math.min(p1, p2) + "-" + Math.max(p1, p2), 1, Integer::sum) == 1;
            long winner = firstMeeting ? Math.min(p1, p2) : Math.max(p1, p2);
            Map<String, Object> m = body(league, s, winner);
            m.put("score1", winner == p1 ? by.get(winner) : 0);
            m.put("score2", winner == p2 ? by.get(winner) : 0);
            MvcTestResult saved = saveMatch(league, m, league.adminToken(), UUID.randomUUID());
            assertThat(saved).hasStatus(201);
            if (winner == a) aWin = read(saved).get("id").asLong();
        }
        JsonNode seeded = tournament(league, id);
        assertThat(series(seeded, "qualifier").get(0).get("score1").asInt() + series(seeded, "qualifier").get(0).get("score2").asInt()).isPositive();
        List<JsonNode> rungs = series(seeded, "climb");
        assertThat(rungs.get(0).get("player1Id").asLong()).isEqualTo(a);
        assertThat(rungs.get(0).get("player2Id").asLong()).isEqualTo(b);
        assertThat(rungs.get(1).get("player2Id").asLong()).isEqualTo(c);

        // A fixed kill count moves the seeds while the ladder hasn't started: a is now first.
        fixKills(league, aWin, a, 40);
        assertThat(series(tournament(league, id), "climb").get(1).get("player2Id").asLong()).isEqualTo(a);
        fixKills(league, aWin, a, 2);
        rungs = series(tournament(league, id), "climb");
        assertThat(rungs.get(1).get("player2Id").asLong()).isEqualTo(c);

        // Once it has, they stay.
        playOk(league, rungs.get(0), b);
        fixKills(league, aWin, a, 40);
        JsonNode after = tournament(league, id);
        assertThat(series(after, "climb").get(0).get("player1Id").asLong()).isEqualTo(a);
        assertThat(series(after, "climb").get(1).get("player2Id").asLong()).isEqualTo(c);
        playOk(league, series(after, "climb").get(0), b);
        assertThat(series(tournament(league, id), "climb").get(1).get("player1Id").asLong()).isEqualTo(b);
    }

    private void fixKills(League league, long matchId, long player, int kills) {
        JsonNode match = null;
        for (JsonNode m : bootstrap(league.id()).get("matches")) if (m.get("id").asLong() == matchId) match = m;
        String field = match.get("player1Id").asLong() == player ? "score1" : "score2";
        assertThat(patchJson("/v1/mlbb/leagues/" + league.id() + "/matches/" + matchId, Map.of(field, kills), league.adminToken())).hasStatusOk();
    }

    @Test
    void aTournamentMatchMustBeItsPlayersInItsRole() {
        League league = newLeague();
        JsonNode t = startWithThree(league, "round_robin");
        JsonNode s = series(t, "round_robin").get(0);
        long third = List.of(league.a().userId(), league.b().userId(), league.c().userId()).stream()
                .filter(p -> p != s.get("player1Id").asLong() && p != s.get("player2Id").asLong()).findFirst().orElseThrow();

        Map<String, Object> wrongPlayers = body(league, s, s.get("player1Id").asLong());
        wrongPlayers.put("player2Id", third);
        assertError(saveMatch(league, wrongPlayers, league.adminToken(), UUID.randomUUID()), 400, "WRONG_PLAYERS");

        Map<String, Object> wrongRole = body(league, s, s.get("player1Id").asLong());
        wrongRole.put("role", s.get("role").asString().equals("Tank") ? "Mage" : "Tank");
        assertError(saveMatch(league, wrongRole, league.adminToken(), UUID.randomUUID()), 400, "WRONG_ROLE");

        // Sides may be swapped; deleting a round-robin game while it's live reopens it.
        Map<String, Object> swapped = body(league, s, s.get("player2Id").asLong());
        swapped.put("player1Id", s.get("player2Id").asLong());
        swapped.put("player2Id", s.get("player1Id").asLong());
        Object c1 = swapped.get("character1Id");
        swapped.put("character1Id", swapped.get("character2Id"));
        swapped.put("character2Id", c1);
        MvcTestResult saved = saveMatch(league, swapped, league.adminToken(), UUID.randomUUID());
        assertThat(saved).hasStatus(201);
        long matchId = read(saved).get("id").asLong();
        JsonNode after = series(tournament(league, t.get("id").asLong()), "round_robin").get(0);
        assertThat(after.get("winnerId").asLong()).isEqualTo(s.get("player2Id").asLong());

        assertThat(delete("/v1/mlbb/leagues/" + league.id() + "/matches/" + matchId, league.adminToken())).hasStatus(204);
        JsonNode reopened = series(tournament(league, t.get("id").asLong()), "round_robin").get(0);
        assertThat(reopened.get("winnerId").isNull()).isTrue();
    }

    @Test
    void theFormatIsAlwaysASurpriseAndNeverTheOneJustPlayed() {
        League league = newLeague();
        String last = null;
        for (int i = 0; i < 6; i++) {
            MvcTestResult r = postJson(base(league), Map.of(), league.adminToken());
            assertThat(r).hasStatus(201);
            JsonNode t = read(r);
            String format = t.get("format").asString();
            assertThat(format).isIn("round_robin", "climb", "double_elim", "lucky_lives", "king_of_the_hill").isNotEqualTo(last);
            assertThat(t.get("joinBy").isNull()).as("no entry deadline").isTrue();
            last = format;
            assertThat(postJson(base(league) + "/" + t.get("id").asLong() + "/cancel", Map.of(), league.adminToken())).hasStatusOk();
        }
    }

    /** This player's hand for the series' current game. */
    private JsonNode hand(League league, JsonNode s, long playerId) {
        String token = java.util.stream.Stream.of(league.a(), league.b(), league.c()).filter(p -> p.userId() == playerId)
                .findFirst().orElseThrow().token();
        return read(get("/v1/mlbb/leagues/" + league.id() + "/series/" + s.get("id").asLong() + "/hand", token));
    }

    @Test
    void everyGameOfASeriesIsItsOwnRoundWithItsOwnRoleAndHand() {
        League league = newLeague();
        JsonNode t = startWithThree(league, "double_elim");
        long id = t.get("id").asLong();
        long a = league.a().userId();
        long b = league.b().userId();
        long c = league.c().userId();
        // Group: a beats both, b beats c. Seeds a, b, c: the upper semi is b vs c.
        for (JsonNode s : series(t, "group")) {
            boolean hasA = s.get("player1Id").asLong() == a || s.get("player2Id").asLong() == a;
            playOk(league, s, hasA ? a : b);
        }
        JsonNode semi = series(tournament(league, id), "upper").get(0);
        assertThat(List.of(semi.get("player1Id").asLong(), semi.get("player2Id").asLong())).containsExactlyInAnyOrder(b, c);
        assertThat(semi.get("games")).hasSize(1);
        String role1 = semi.get("role").asString();
        long game1Hero = hand(league, semi, b).get("heroIds").get(0).asLong();
        long game1 = playOk(league, semi, b);

        // Game 2: its own role, never game 1's, and a new hand without the hero b just played.
        JsonNode now = fresh(league, semi);
        assertThat(now.get("games")).hasSize(2);
        assertThat(now.get("games").get(0).get("matchId").asLong()).isEqualTo(game1);
        assertThat(now.get("games").get(1).get("matchId").isNull()).isTrue();
        assertThat(now.get("role").asString()).isNotEqualTo(role1);
        JsonNode hand2 = hand(league, now, b);
        assertThat(hand2.get("game").asInt()).isEqualTo(2);
        assertThat(hand2.get("role").asString()).isEqualTo(now.get("role").asString());
        assertThat(hand2.get("pickedHeroId").isNull()).as("a new pick for a new game").isTrue();
        hand2.get("heroIds").forEach(h -> assertThat(h.asLong()).isNotEqualTo(game1Hero));
        // Game 1's role is refused now.
        Map<String, Object> old = body(league, now, b);
        old.put("role", role1);
        assertError(saveMatch(league, old, league.adminToken(), UUID.randomUUID()), 400, "WRONG_ROLE");

        playOk(league, semi, c);
        // Game 1 can't be fixed once a later game of the series is played.
        assertError(delete("/v1/mlbb/leagues/" + league.id() + "/matches/" + game1, league.adminToken()), 409, "LATER_GAMES_PLAYED");
        assertThat(fresh(league, semi).get("games")).hasSize(3);
    }

    @Test
    void doubleEliminationGivesEveryoneASecondLife() {
        League league = newLeague();
        JsonNode t = startWithThree(league, "double_elim");
        long id = t.get("id").asLong();
        long a = league.a().userId();
        long b = league.b().userId();
        long c = league.c().userId();
        assertThat(series(t, "group")).hasSize(3);
        assertThat(series(t, "upper")).hasSize(2);
        assertThat(series(t, "lower")).hasSize(1);
        assertThat(series(t, "grand")).singleElement().satisfies(g -> assertThat(g.get("winsNeeded").asInt()).isEqualTo(3));
        assertThat(series(t, "upper").get(0).get("winsNeeded").asInt()).isEqualTo(2);

        // Group: a beats both, b beats c. Seeds: a, b, c.
        for (JsonNode s : series(t, "group")) {
            boolean hasA = s.get("player1Id").asLong() == a || s.get("player2Id").asLong() == a;
            playOk(league, s, hasA ? a : b);
        }
        // Upper semi (seed 2 vs 3): c beats b, 2–0. b isn't out: he drops to the lower bracket.
        JsonNode semi = series(tournament(league, id), "upper").get(0);
        playOk(league, semi, c);
        playOk(league, semi, c);
        // Upper final: seed 1 a vs c. a wins 2–0 and goes straight to the grand final; c drops.
        JsonNode upperFinal = series(tournament(league, id), "upper").get(1);
        assertThat(List.of(upperFinal.get("player1Id").asLong(), upperFinal.get("player2Id").asLong())).containsExactly(a, c);
        playOk(league, upperFinal, a);
        playOk(league, upperFinal, a);
        // Lower final: the two who lost once, b and c. b wins: c has lost twice and is out.
        JsonNode lowerFinal = series(tournament(league, id), "lower").get(0);
        assertThat(List.of(lowerFinal.get("player1Id").asLong(), lowerFinal.get("player2Id").asLong())).containsExactly(b, c);
        playOk(league, lowerFinal, b);
        playOk(league, lowerFinal, b);
        // Grand final, best of 5, both at 0–0: b (who lost the first series) comes back and wins it 3–1.
        JsonNode grand = series(tournament(league, id), "grand").get(0);
        assertThat(List.of(grand.get("player1Id").asLong(), grand.get("player2Id").asLong())).containsExactly(a, b);
        assertThat(grand.get("wins1").asInt() + grand.get("wins2").asInt()).isZero();
        playOk(league, grand, b);
        playOk(league, grand, a);
        playOk(league, grand, b);
        assertThat(tournament(league, id).get("status").asString()).isEqualTo("live");
        playOk(league, grand, b);
        JsonNode done = tournament(league, id);
        assertThat(done.get("status").asString()).isEqualTo("finished");
        assertThat(done.get("championUserId").asLong()).isEqualTo(b);
    }

    // ------------------------------------------------------------------ Lucky Lives (owner 2026-12-30)

    /** The next game of the series with these kills (a kill on you costs a life). */
    private long playKills(League league, JsonNode s, long winner, int kills1, int kills2) {
        Map<String, Object> b = body(league, fresh(league, s), winner);
        b.put("score1", kills1);
        b.put("score2", kills2);
        MvcTestResult r = saveMatch(league, b, league.adminToken(), UUID.randomUUID());
        assertThat(r).hasStatus(201);
        return read(r).get("id").asLong();
    }

    private void deal(League league, long tournamentId, int a, int b, int c) {
        for (var e : Map.of(league.a().userId(), a, league.b().userId(), b, league.c().userId(), c).entrySet()) {
            sql.sql("update tournament_entries set lives = :n where tournament_id = :t and user_id = :u")
                    .param("n", e.getValue()).param("t", tournamentId).param("u", e.getKey()).update();
        }
    }

    private static int left(JsonNode t, long userId) {
        for (JsonNode e : t.get("entries")) if (e.get("userId").asLong() == userId) return e.get("livesLeft").asInt();
        throw new IllegalStateException("no entry " + userId);
    }

    /** The games of a round, in order. */
    private List<JsonNode> round(League league, long id, int round) {
        return series(tournament(league, id), "lives").stream().filter(s -> s.get("round").asInt() == round).toList();
    }

    /** Plays the round's game between these two: the winner's kills, then the loser's. Returns the match's id. */
    private long beat(League league, long id, int round, long winner, long loser, int winnerKills, int loserKills) {
        JsonNode g = round(league, id, round).stream().filter(s -> {
            List<Long> two = List.of(s.get("player1Id").asLong(), s.get("player2Id").asLong());
            return two.contains(winner) && two.contains(loser);
        }).findFirst().orElseThrow();
        boolean first = g.get("player1Id").asLong() == winner;
        return playKills(league, g, winner, first ? winnerKills : loserKills, first ? loserKills : winnerKills);
    }

    private static boolean isIn(List<JsonNode> games, long player) {
        return games.stream().anyMatch(s -> s.get("player1Id").asLong() == player || s.get("player2Id").asLong() == player);
    }

    @Test
    void aRoundOfLuckyLivesIsEveryoneAgainstEveryoneAndEveryDeathCostsALife() {
        League league = newLeague();
        JsonNode t = startWithThree(league, "lucky_lives");
        long id = t.get("id").asLong();
        long a = league.a().userId();
        long b = league.b().userId();
        long c = league.c().userId();
        assertThat(t.get("entries")).allMatch(e -> e.get("lives").isNull());
        // Three games, each with its own role; nobody sits out.
        assertThat(series(t, null)).hasSize(3);
        assertThat(series(t, null).stream().map(s -> s.get("role").asString()).distinct().count()).isEqualTo(3);
        deal(league, id, 11, 9, 12);
        beat(league, id, 1, a, b, 3, 1);
        JsonNode one = tournament(league, id);
        assertThat(List.of(left(one, a), left(one, b), left(one, c))).containsExactly(10, 6, 12);
        // The next round waits for all three games; they can be played in any order.
        assertThat(round(league, id, 2)).isEmpty();
        beat(league, id, 1, c, b, 2, 0);
        assertThat(round(league, id, 2)).isEmpty();
        beat(league, id, 1, a, c, 0, 0); // by the turret, nobody died: it still costs c a life
        JsonNode two = tournament(league, id);
        assertThat(List.of(left(two, a), left(two, b), left(two, c))).containsExactly(10, 4, 11);
        assertThat(two.get("status").asString()).isEqualTo("live");
        assertThat(round(league, id, 2)).hasSize(3);
    }

    private static JsonNode entry(JsonNode t, long userId) {
        for (JsonNode e : t.get("entries")) if (e.get("userId").asLong() == userId) return e;
        throw new IllegalStateException("no entry " + userId);
    }

    @Test
    void livesAreDrawnOnlyWhenAPlayerThrowsTheirDiceAndOnlyOnce() {
        League league = newLeague();
        long id = announceTournament(league, "lucky_lives");
        String roll = base(league) + "/" + id + "/roll";
        for (Player p : List.of(league.a(), league.b(), league.c())) {
            assertThat(postJson(base(league) + "/" + id + "/join", Map.of(), p.token())).hasStatusOk();
        }
        assertThat(postJson(roll, Map.of(), league.a().token())).hasStatus(409); // not live yet
        assertThat(postJson(base(league) + "/" + id + "/start", Map.of(), league.adminToken())).hasStatusOk();
        long a = league.a().userId();
        long b = league.b().userId();
        long c = league.c().userId();
        assertThat(tournament(league, id).get("entries")).allMatch(e -> e.get("lives").isNull() && e.get("livesLeft").isNull());
        assertThat(postJson(roll, Map.of(), null)).hasStatus(401);
        assertThat(postJson(roll, Map.of(), newLeague().a().token())).hasStatus(403);

        MvcTestResult thrown = postJson(roll, Map.of(), league.a().token());
        assertThat(thrown).hasStatusOk();
        int lives = entry(read(thrown), a).get("lives").asInt();
        assertThat(lives).isIn(6, 8, 9, 10, 11, 12, 14);
        assertThat(entry(read(thrown), a).get("livesLeft").asInt()).isEqualTo(lives);
        assertThat(entry(read(thrown), b).get("lives").isNull()).isTrue();
        // Again and again: still the first throw.
        for (int i = 0; i < 8; i++) assertThat(entry(read(postJson(roll, Map.of(), league.a().token())), a).get("lives").asInt()).isEqualTo(lives);

        // b plays without having thrown: theirs are thrown for them, so the game counts. c hasn't played: still to throw, still in.
        beat(league, id, 1, a, b, 1, 0);
        JsonNode t = tournament(league, id);
        assertThat(entry(t, b).get("lives").asInt()).isIn(6, 8, 9, 10, 11, 12, 14);
        assertThat(left(t, b)).isEqualTo(entry(t, b).get("lives").asInt() - 1);
        assertThat(left(t, a)).isEqualTo(lives);
        assertThat(entry(t, c).get("lives").isNull()).isTrue();
        assertThat(round(league, id, 1)).hasSize(3);
        assertThat(postJson(roll, Map.of(), league.c().token())).hasStatusOk();
        assertThat(entry(tournament(league, id), c).get("lives").isNull()).isFalse();
    }

    @Test
    void aWinKeepsTheLastLifeAndALossTakesIt() {
        League league = newLeague();
        long id = startWithThree(league, "lucky_lives").get("id").asLong();
        long a = league.a().userId();
        long b = league.b().userId();
        long c = league.c().userId();
        deal(league, id, 2, 12, 5);
        // a dies twice on two lives but wins: still in, with one, and their other game is still on.
        beat(league, id, 1, a, b, 3, 2);
        assertThat(left(tournament(league, id), a)).isEqualTo(1);
        assertThat(round(league, id, 1)).hasSize(3);
        // Then a loses: out, and the real score stays in the history.
        beat(league, id, 1, c, a, 1, 0);
        JsonNode out = tournament(league, id);
        assertThat(left(out, a)).isZero();
        for (JsonNode e : out.get("entries")) if (e.get("userId").asLong() == a) assertThat(e.get("outInRound").asInt()).isEqualTo(1);
        // The last two finish the round and play on, one game a round, until one is left.
        beat(league, id, 1, b, c, 3, 0);
        assertThat(left(tournament(league, id), c)).isEqualTo(2);
        assertThat(round(league, id, 2)).hasSize(1);
        assertThat(isIn(round(league, id, 2), a)).isFalse();
        beat(league, id, 2, b, c, 3, 1);
        JsonNode done = tournament(league, id);
        assertThat(done.get("status").asString()).isEqualTo("finished");
        assertThat(done.get("championUserId").asLong()).isEqualTo(b);
        assertThat(series(done, null)).hasSize(4).allMatch(s -> !s.get("winnerId").isNull());
    }

    @Test
    void whoeverIsOutPlaysNoMoreGamesAndUndoingTheirLossBringsThemBack() {
        League league = newLeague();
        long id = startWithThree(league, "lucky_lives").get("id").asLong();
        long a = league.a().userId();
        long b = league.b().userId();
        long c = league.c().userId();
        deal(league, id, 2, 12, 12);
        long lost = beat(league, id, 1, b, a, 3, 1);
        // a is out in their first game: a against c is off, b against c goes on.
        List<JsonNode> left = round(league, id, 1);
        assertThat(left).hasSize(2);
        assertThat(isIn(left.stream().filter(s -> s.get("winnerId").isNull()).toList(), a)).isFalse();
        beat(league, id, 1, c, b, 3, 2);
        assertThat(round(league, id, 2)).hasSize(1);
        // The match was entered wrong and is deleted: round 2 goes, and a has both their games to play again.
        assertThat(delete("/v1/mlbb/leagues/" + league.id() + "/matches/" + lost, league.adminToken())).hasStatus2xxSuccessful();
        JsonNode back = tournament(league, id);
        assertThat(left(back, a)).isEqualTo(2);
        assertThat(round(league, id, 2)).isEmpty();
        assertThat(round(league, id, 1)).hasSize(3);
        assertThat(round(league, id, 1).stream().filter(s -> s.get("winnerId").isNull()).count()).isEqualTo(2);
    }

    /** Five rounds in which everybody wins one game and loses one, 1 to 0: 3 lives each in rounds 1 to 3, 4 each in 4 and 5. Returns the last match. */
    private long fiveEvenRounds(League league, long id) {
        long a = league.a().userId();
        long b = league.b().userId();
        long c = league.c().userId();
        long last = 0;
        for (int round = 1; round <= 5; round++) {
            beat(league, id, round, a, b, 1, 0);
            beat(league, id, round, b, c, 1, 0);
            last = beat(league, id, round, c, a, 1, 0);
        }
        return last;
    }

    @Test
    void afterFiveRoundsOfLuckyLivesTheMostLivesWins() {
        League league = newLeague();
        long id = startWithThree(league, "lucky_lives").get("id").asLong();
        deal(league, id, 14, 13, 12);
        fiveEvenRounds(league, id);
        JsonNode t = tournament(league, id);
        assertThat(List.of(left(t, league.a().userId()), left(t, league.b().userId()), left(t, league.c().userId()))).containsExactly(7, 6, 5);
        assertThat(t.get("status").asString()).isEqualTo("finished");
        assertThat(t.get("championUserId").asLong()).isEqualTo(league.a().userId());
        assertThat(series(t, null)).hasSize(15);
    }

    @Test
    void levelAfterFiveRoundsOfLuckyLivesOneGameDecidesIt() {
        League league = newLeague();
        long id = startWithThree(league, "lucky_lives").get("id").asLong();
        long a = league.a().userId();
        long c = league.c().userId();
        deal(league, id, 14, 12, 14);
        long last = fiveEvenRounds(league, id);
        JsonNode t = tournament(league, id);
        assertThat(t.get("status").asString()).isEqualTo("live");
        assertThat(round(league, id, 6)).isEmpty();
        // Level on kills too: who won last is named first.
        assertThat(series(t, "decider")).hasSize(1);
        JsonNode decider = series(t, "decider").get(0);
        assertThat(List.of(decider.get("player1Id").asLong(), decider.get("player2Id").asLong())).containsExactly(c, a);
        // The last game is deleted: it is to be played again, and there is no decider until it is.
        assertThat(delete("/v1/mlbb/leagues/" + league.id() + "/matches/" + last, league.adminToken())).hasStatus2xxSuccessful();
        assertThat(series(tournament(league, id), "decider")).isEmpty();
        beat(league, id, 5, c, a, 1, 0);
        JsonNode again = series(tournament(league, id), "decider").get(0);
        // The decider costs no lives: its winner takes the title, whatever the kills.
        playKills(league, again, a, 2, 3);
        JsonNode done = tournament(league, id);
        assertThat(done.get("status").asString()).isEqualTo("finished");
        assertThat(done.get("championUserId").asLong()).isEqualTo(a);
        assertThat(List.of(left(done, a), left(done, c))).containsExactly(7, 7);
    }

    @Test
    void theAdminCanStartATournamentOverUntilSomebodyHasPlayed() {
        League league = newLeague();
        JsonNode t = startWithThree(league, "lucky_lives");
        long id = t.get("id").asLong();
        String path = base(league) + "/" + id + "/restart";
        assertThat(postJson(base(league) + "/" + id + "/roll", Map.of(), league.a().token())).hasStatusOk();
        List<Long> before = series(t, null).stream().map(s -> s.get("id").asLong()).toList();
        lockedHero(league, series(t, null).get(0), series(t, null).get(0).get("player1Id").asLong()); // a hero is picked, nothing played
        assertThat(postJson(path, Map.of(), league.a().token())).hasStatus(403);
        MvcTestResult r = postJson(path, Map.of(), league.adminToken());
        assertThat(r).hasStatusOk();
        JsonNode over = read(r);
        // The same tournament, title and players; new games, with new hands nobody has picked from.
        assertThat(over.get("id").asLong()).isEqualTo(id);
        assertThat(over.get("titleId").asLong()).isEqualTo(t.get("titleId").asLong());
        assertThat(over.get("status").asString()).isEqualTo("live");
        assertThat(over.get("entries").size()).isEqualTo(3);
        assertThat(over.get("entries")).allMatch(e -> e.get("lives").isNull()); // everyone rolls again
        List<JsonNode> games = series(over, null);
        assertThat(games).hasSize(3);
        assertThat(games.stream().map(s -> s.get("id").asLong()).toList()).doesNotContainAnyElementsOf(before);
        JsonNode hand = read(get("/v1/mlbb/leagues/" + league.id() + "/series/" + games.get(0).get("id").asLong() + "/hand", league.a().token()));
        assertThat(hand.get("pickedHeroId") == null || hand.get("pickedHeroId").isNull()).isTrue();
        // Once a game has been played it stays as it is.
        beat(league, id, 1, league.a().userId(), league.b().userId(), 3, 0);
        assertThat(postJson(path, Map.of(), league.adminToken())).hasStatus(409);
    }

    // ------------------------------------------------------------------ King of the Hill

    /** The one game that is on, on the hill: player 1 is the king, player 2 the challenger. */
    private JsonNode onTheHill(League league, long id) {
        List<JsonNode> open = series(tournament(league, id), "hill").stream().filter(s -> s.get("winnerId").isNull()).toList();
        assertThat(open).hasSize(1);
        return open.get(0);
    }

    private static void assertUp(JsonNode game, long king, long challenger) {
        assertThat(List.of(game.get("player1Id").asLong(), game.get("player2Id").asLong())).containsExactly(king, challenger);
    }

    /** A King of the Hill with its first stage played: a beat both others and b beat c, so a is king, then b, then c. */
    private long hillWithAFirst(League league) {
        JsonNode t = startWithThree(league, "king_of_the_hill");
        long a = league.a().userId();
        for (JsonNode s : series(t, "qualifier")) {
            boolean hasA = s.get("player1Id").asLong() == a || s.get("player2Id").asLong() == a;
            playOk(league, s, hasA ? a : league.b().userId());
        }
        return t.get("id").asLong();
    }

    @Test
    void everyonePlaysEveryoneOnceForWhoIsKingFirst() {
        League league = newLeague();
        JsonNode t = startWithThree(league, "king_of_the_hill");
        long id = t.get("id").asLong();
        List<JsonNode> first = series(t, "qualifier");
        assertThat(series(t, null)).hasSize(3);
        assertThat(first).hasSize(3).allMatch(s -> s.get("winsNeeded").asInt() == 1);
        assertThat(first.stream().map(s -> s.get("role").asString()).distinct().count()).isEqualTo(3);
        playOk(league, first.get(0), league.b().userId()); // b beats a
        playOk(league, first.get(1), league.c().userId()); // c beats a
        assertThat(series(tournament(league, id), "hill")).isEmpty();
        playOk(league, first.get(2), league.c().userId()); // c beats b
        // c won both: king. b, second, is first in line.
        assertUp(onTheHill(league, id), league.c().userId(), league.b().userId());
        assertThat(tournament(league, id).get("status").asString()).isEqualTo("live");
    }

    @Test
    void levelOnWinsTheKillsSayWhoIsKingFirst() {
        League league = newLeague();
        JsonNode t = startWithThree(league, "king_of_the_hill");
        long id = t.get("id").asLong();
        List<JsonNode> first = series(t, "qualifier"); // a-b, c-a, b-c
        playKills(league, first.get(0), league.a().userId(), 3, 2); // a +1
        playKills(league, first.get(1), league.c().userId(), 3, 1); // c +2, a -2
        playKills(league, first.get(2), league.b().userId(), 3, 0); // b +3, c -3
        assertUp(onTheHill(league, id), league.b().userId(), league.a().userId()); // b +2, a -1, c -1: a has more kills over the stage
    }

    @Test
    void theLoserGoesToTheBackAndThreeWinsAsKingInAllTakeTheTitle() {
        League league = newLeague();
        long id = hillWithAFirst(league);
        long a = league.a().userId();
        long b = league.b().userId();
        long c = league.c().userId();
        String role = null;
        // king, challenger, winner of each game.
        long[][] games = {{a, b, a}, {a, c, a}, {a, b, b}, {b, c, b}, {b, a, a}, {a, c, a}};
        for (long[] g : games) {
            JsonNode on = onTheHill(league, id);
            assertUp(on, g[0], g[1]);
            assertThat(on.get("role").asString()).isNotEqualTo(role);
            role = on.get("role").asString();
            // A new hand every time: nothing is picked yet.
            JsonNode hand = read(get("/v1/mlbb/leagues/" + league.id() + "/series/" + on.get("id").asLong() + "/hand", league.a().token()));
            assertThat(hand.get("pickedHeroId") == null || hand.get("pickedHeroId").isNull()).isTrue();
            assertThat(tournament(league, id).get("status").asString()).isEqualTo("live");
            playOk(league, on, g[2]);
        }
        // a won two, lost the hill, took it back (which counts for nothing) and won the third.
        JsonNode over = tournament(league, id);
        assertThat(over.get("status").asString()).isEqualTo("finished");
        assertThat(over.get("championUserId").asLong()).isEqualTo(a);
        assertThat(series(over, "hill")).hasSize(6).allMatch(s -> !s.get("winnerId").isNull());
    }

    @Test
    void onlyTheLastGameOnTheHillCanBeTakenBackAndTheNextOneFollowsIt() {
        League league = newLeague();
        long id = hillWithAFirst(league);
        long a = league.a().userId();
        long b = league.b().userId();
        long c = league.c().userId();
        String matches = "/v1/mlbb/leagues/" + league.id() + "/matches/";
        long first = playOk(league, onTheHill(league, id), a);
        long second = playOk(league, onTheHill(league, id), c); // c takes the hill from a
        assertUp(onTheHill(league, id), c, b);
        assertThat(delete(matches + first, league.adminToken())).hasStatus(409); // the game after it was played on it
        assertThat(delete(matches + second, league.adminToken())).hasStatus2xxSuccessful();
        // a is king again with c still to beat, and there is only that one game on.
        assertUp(onTheHill(league, id), a, c);
        assertThat(series(tournament(league, id), "hill")).hasSize(2);
        playOk(league, onTheHill(league, id), a);
        assertUp(onTheHill(league, id), a, b);
    }

    @Test
    void aFirstStageGameTakenBackClearsTheHillUntilItIsPlayedAgain() {
        League league = newLeague();
        long id = hillWithAFirst(league);
        long a = league.a().userId();
        long b = league.b().userId();
        long c = league.c().userId();
        JsonNode bc = series(tournament(league, id), "qualifier").stream()
                .filter(s -> s.get("player1Id").asLong() != a && s.get("player2Id").asLong() != a).findFirst().orElseThrow();
        String match = "/v1/mlbb/leagues/" + league.id() + "/matches/" + bc.get("matchIds").get(0).asLong();
        assertThat(delete(match, league.adminToken())).hasStatus2xxSuccessful();
        assertThat(series(tournament(league, id), "hill")).isEmpty();
        long again = playOk(league, bc, c); // now c is second
        assertUp(onTheHill(league, id), a, c);
        // Once the hill has been played on, the stage before it stays.
        playOk(league, onTheHill(league, id), a);
        assertThat(delete("/v1/mlbb/leagues/" + league.id() + "/matches/" + again, league.adminToken())).hasStatus(409);
        assertUp(onTheHill(league, id), a, b);
    }

    @Test
    void twoCanPlayKingOfTheHillToo() {
        League league = newLeague();
        long id = announceTournament(league, "king_of_the_hill");
        for (Player p : List.of(league.a(), league.b())) assertThat(postJson(base(league) + "/" + id + "/join", Map.of(), p.token())).hasStatusOk();
        assertThat(postJson(base(league) + "/" + id + "/start", Map.of(), league.adminToken())).hasStatusOk();
        long a = league.a().userId();
        long b = league.b().userId();
        playOk(league, series(tournament(league, id), "qualifier").get(0), a);
        playOk(league, onTheHill(league, id), b); // b takes the hill
        for (int i = 0; i < 3; i++) {
            assertUp(onTheHill(league, id), b, a);
            playOk(league, onTheHill(league, id), b);
        }
        assertThat(tournament(league, id).get("championUserId").asLong()).isEqualTo(b);
    }
}
