package com.abdaalrana.arena.games.mlbb.tournaments;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.games.mlbb.heroes.CharacterEntity;
import com.abdaalrana.arena.support.IntegrationTest;

class TournamentHeroesIntegrationTest extends IntegrationTest {

    private record Setup(League league, long tournamentId) {
    }

    private static String tournaments(League league) {
        return "/v1/leagues/" + league.id() + "/tournaments";
    }

    private static String mlbb(League league) {
        return "/v1/mlbb/leagues/" + league.id();
    }

    /** A round robin with a, b and c in, announced (not started). */
    private Setup announced() {
        League league = newLeague();
        long id = announceTournament(league, "round_robin");
        for (Player p : List.of(league.a(), league.b(), league.c())) {
            assertThat(postJson(tournaments(league) + "/" + id + "/join", Map.of(), p.token())).hasStatusOk();
        }
        return new Setup(league, id);
    }

    private JsonNode start(Setup s) {
        MvcTestResult r = postJson(tournaments(s.league()) + "/" + s.tournamentId() + "/start", Map.of(), s.league().adminToken());
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private static List<JsonNode> seriesOf(JsonNode t) {
        List<JsonNode> out = new ArrayList<>();
        t.get("series").forEach(out::add);
        return out;
    }

    private Player playerById(League league, long id) {
        for (Player p : List.of(league.a(), league.b(), league.c())) if (p.userId() == id) return p;
        throw new IllegalArgumentException();
    }

    private JsonNode hand(League league, JsonNode series, Player p) {
        MvcTestResult r = get(mlbb(league) + "/series/" + series.get("id").asLong() + "/hand", p.token());
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private static List<Long> ids(JsonNode array) {
        List<Long> out = new ArrayList<>();
        array.forEach(n -> out.add(n.asLong()));
        return out;
    }

    private JsonNode faceOff(League league, JsonNode series, String token) {
        MvcTestResult r = get(mlbb(league) + "/series/" + series.get("id").asLong() + "/face-off", token);
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private JsonNode pick(League league, JsonNode series, Player p, long heroId) {
        MvcTestResult r = postJson(mlbb(league) + "/series/" + series.get("id").asLong() + "/hand/pick", Map.of("heroId", heroId), p.token());
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private JsonNode picksOf(League league, long tournamentId, JsonNode series) {
        for (JsonNode n : read(get(mlbb(league) + "/tournaments/" + tournamentId + "/picks", null))) {
            if (n.get("seriesId").asLong() == series.get("id").asLong()) return n;
        }
        throw new IllegalStateException("no picks row");
    }

    /** The heroes MLBB's own 1v1 mode bans (games/mlbb.json). */
    private List<Long> standing() {
        List<Long> out = new ArrayList<>();
        for (CharacterEntity c : characters.findByGameIdOrderByNameAsc("mlbb")) {
            if (List.of("Chip", "Ling", "Yin").contains(c.getName())) out.add(c.getId());
        }
        return out;
    }

    @Test
    void everyTournamentStartsWithTheGamesOwnBans() {
        Setup s = announced();
        League league = s.league();
        String bans = mlbb(league) + "/tournaments/" + s.tournamentId() + "/bans";
        assertThat(standing()).hasSize(3);
        // Nobody set a ban: the three the 1v1 mode bans are there from the start.
        assertThat(ids(read(get(bans, null)).get("heroIds"))).containsExactlyInAnyOrderElementsOf(standing());
        // The admin can't take them off, only add to them.
        assertThat(putJson(bans, Map.of("heroIds", List.of()), league.adminToken())).hasStatusOk();
        assertThat(ids(read(get(bans, null)).get("heroIds"))).containsExactlyInAnyOrderElementsOf(standing());
        // The app knows which they are before there is a tournament (the new-tournament page).
        assertThat(ids(read(get(mlbb(league) + "/bootstrap", null)).get("standingBanIds"))).containsExactlyInAnyOrderElementsOf(standing());
    }

    @Test
    void bansAreSetBeforeTheStartAndNeverInAHand() {
        Setup s = announced();
        League league = s.league();
        String bans = mlbb(league) + "/tournaments/" + s.tournamentId() + "/bans";
        List<Long> banned = new ArrayList<>();
        for (CharacterEntity c : characters.findByGameIdOrderByNameAsc("mlbb")) {
            if (c.isActive() && banned.size() < 40) banned.add(c.getId());
        }
        assertThat(putJson(bans, Map.of("heroIds", banned), league.a().token())).hasStatus(403);
        assertThat(putJson(bans, Map.of("heroIds", banned), league.adminToken())).hasStatusOk();
        // The admin's bans, and the game's own on top (they can't be taken off).
        List<Long> all = new ArrayList<>(banned);
        for (Long id : standing()) if (!all.contains(id)) all.add(id);
        assertThat(ids(read(get(bans, null)).get("heroIds"))).containsExactlyInAnyOrderElementsOf(all);

        JsonNode t = start(s);
        assertError(putJson(bans, Map.of("heroIds", List.of()), league.adminToken()), 409, "TOURNAMENT_STARTED");
        for (JsonNode series : seriesOf(t)) {
            for (String side : List.of("player1Id", "player2Id")) {
                assertThat(ids(hand(league, series, playerById(league, series.get(side).asLong())).get("heroIds")))
                        .hasSize(3).doesNotContainAnyElementsOf(banned);
            }
        }
    }

    @Test
    void aHandIsPrivateAndThePickIsBlindUntilBothHavePicked() {
        Setup s = announced();
        League league = s.league();
        JsonNode series = seriesOf(start(s)).get(0);
        String path = mlbb(league) + "/series/" + series.get("id").asLong();
        Player p1 = playerById(league, series.get("player1Id").asLong());
        Player p2 = playerById(league, series.get("player2Id").asLong());
        Player outsider = List.of(league.a(), league.b(), league.c()).stream().filter(p -> p != p1 && p != p2).findFirst().orElseThrow();
        String role = series.get("role").asString();

        // Signed out: no hand, no Face-off. Not your match, or another player's hand: no.
        assertThat(get(path + "/hand", null)).hasStatus(401);
        assertThat(get(path + "/face-off", null)).hasStatus(401);
        assertError(get(path + "/hand", outsider.token()), 403, "NOT_YOUR_MATCH");
        assertError(get(path + "/hand?player=" + p1.userId(), league.adminToken()), 403, "NOT_YOUR_HAND");
        assertError(get(path + "/hand?player=" + p1.userId(), p2.token()), 403, "NOT_YOUR_HAND");

        JsonNode h1 = hand(league, series, p1);
        List<Long> hand1 = ids(h1.get("heroIds"));
        assertThat(hand1).hasSize(3);
        for (Long id : hand1) {
            CharacterEntity c = characters.findById(id).orElseThrow();
            assertThat(role.equalsIgnoreCase(c.getPrimaryRole()) || role.equalsIgnoreCase(c.getSecondaryRole())).isTrue();
        }
        assertThat(ids(hand(league, series, p1).get("heroIds"))).isEqualTo(hand1); // dealt once
        long notMine = characters.findByGameIdOrderByNameAsc("mlbb").stream().map(CharacterEntity::getId)
                .filter(id -> !hand1.contains(id)).findFirst().orElseThrow();
        assertError(postJson(path + "/hand/pick", Map.of("heroId", notMine), p1.token()), 400, "NOT_IN_HAND");

        // p1 picks, then changes their mind: everyone sees "picked", nobody sees what.
        pick(league, series, p1, hand1.get(0));
        JsonNode h = pick(league, series, p1, hand1.get(1));
        assertThat(h.get("pickedHeroId").asLong()).isEqualTo(hand1.get(1));
        JsonNode status = picksOf(league, s.tournamentId(), series);
        assertThat(status.get("player1Picked").asBoolean()).isTrue();
        assertThat(status.get("player2Picked").asBoolean()).isFalse();
        JsonNode f = read(get(path + "/face-off", p2.token()));
        assertThat(f.get("picked1").asBoolean()).isTrue();
        assertThat(f.get("hero1").isNull()).isTrue();
        assertThat(f.toString()).doesNotContain("heroIds");
        assertThat(hand(league, series, p2).get("opponentPicked").asBoolean()).isTrue();

        // p2 picks: Face-off reveals both, and the picks are set.
        long hero2 = ids(hand(league, series, p2).get("heroIds")).get(0);
        pick(league, series, p2, hero2);
        JsonNode revealed = read(get(path + "/face-off", outsider.token()));
        assertThat(revealed.get("hero1").asLong()).isEqualTo(hand1.get(1));
        assertThat(revealed.get("hero2").asLong()).isEqualTo(hero2);
        assertError(postJson(path + "/hand/pick", Map.of("heroId", hand1.get(0)), p1.token()), 409, "PICKS_SET");
    }

    @Test
    void theAdminPicksForAPlayerWithoutALogin(@Autowired JdbcClient jdbc) {
        Setup s = announced();
        League league = s.league();
        JsonNode series = seriesOf(start(s)).get(0);
        Player p1 = playerById(league, series.get("player1Id").asLong());
        jdbc.sql("update users set username = null, password_hash = null where id = :u").param("u", p1.userId()).update();
        String path = mlbb(league) + "/series/" + series.get("id").asLong();

        JsonNode h = read(get(path + "/hand?player=" + p1.userId(), league.adminToken()));
        long hero = ids(h.get("heroIds")).get(2);
        MvcTestResult r = postJson(path + "/hand/pick", Map.of("heroId", hero, "playerId", p1.userId()), league.adminToken());
        assertThat(r).hasStatusOk();
        assertThat(picksOf(league, s.tournamentId(), series).get("player1Picked").asBoolean()).isTrue();
    }

    @Test
    void anAdminWhoPlaysAPlayerWithoutALoginNeverSeesTheirHandAndArenaPicksBlind(@Autowired JdbcClient jdbc) {
        Setup s = announced();
        League league = s.league();
        JsonNode series = seriesOf(start(s)).get(0);
        Player p1 = playerById(league, series.get("player1Id").asLong());
        Player p2 = playerById(league, series.get("player2Id").asLong());
        // p1 is the admin here and plays p2, who has no login.
        jdbc.sql("update users set role = 'ADMIN' where id = :u").param("u", p1.userId()).update();
        jdbc.sql("update users set username = null, password_hash = null where id = :u").param("u", p2.userId()).update();
        String admin = accessToken(users.findById(p1.userId()).orElseThrow());
        String path = mlbb(league) + "/series/" + series.get("id").asLong() + "/hand";

        assertError(get(path + "?player=" + p2.userId(), admin), 403, "OPPONENT_HAND");
        assertError(postJson(path + "/pick", Map.of("heroId", 1L, "playerId", p2.userId()), admin), 403, "OPPONENT_HAND");
        Map<String, Object> blind = new HashMap<>();
        blind.put("playerId", p2.userId());
        MvcTestResult r = postJson(path + "/pick", blind, admin);
        assertThat(r).hasStatusOk();
        assertThat(read(r).get("heroIds").size()).isZero();
        assertThat(read(r).get("pickedHeroId").isNull()).isTrue();
        JsonNode f = read(get(mlbb(league) + "/series/" + series.get("id").asLong() + "/face-off", admin));
        assertThat(f.get(p2.userId() == f.get("player1Id").asLong() ? "picked1" : "picked2").asBoolean()).isTrue();
        assertThat(f.get("hero1").isNull()).isTrue(); // hidden until the admin picks too
        // Your own pick is never random.
        assertError(postJson(path + "/pick", Map.of(), admin), 400, "PICK_A_HERO");
    }

    @Test
    void aTournamentMatchPlaysThePickedHeroesAndAPlayedHeroIsNotDealtAgain() {
        Setup s = announced();
        League league = s.league();
        List<JsonNode> all = seriesOf(start(s));
        JsonNode first = all.get(0);
        long p1 = first.get("player1Id").asLong();
        long p2 = first.get("player2Id").asLong();
        Map<String, Object> body = new HashMap<>();
        body.put("role", first.get("role").asString());
        body.put("player1Id", p1);
        body.put("player2Id", p2);
        body.put("winnerId", p1);
        body.put("score1", 2);
        body.put("score2", 0);
        body.put("seriesId", first.get("id").asLong());

        long mine = ids(hand(league, first, playerById(league, p1)).get("heroIds")).get(0);
        long theirs = ids(hand(league, first, playerById(league, p2)).get("heroIds")).get(0);
        body.put("character1Id", mine);
        body.put("character2Id", theirs);
        assertError(saveMatch(league, body, league.adminToken(), UUID.randomUUID()), 409, "HEROES_NOT_PICKED");

        pick(league, first, playerById(league, p1), mine);
        pick(league, first, playerById(league, p2), theirs);
        long other = characters.findByGameIdOrderByNameAsc("mlbb").stream().map(CharacterEntity::getId)
                .filter(id -> id != mine && id != theirs).findFirst().orElseThrow();
        body.put("character1Id", other);
        assertError(saveMatch(league, body, league.adminToken(), UUID.randomUUID()), 400, "NOT_THE_PICKED_HERO");
        body.put("character1Id", mine);
        assertThat(saveMatch(league, body, league.adminToken(), UUID.randomUUID())).hasStatus(201);

        // p1's next game in the same round (same role) never deals the hero they just played.
        JsonNode next = all.stream().filter(x -> x.get("round").asInt() == first.get("round").asInt() && x != first
                && (x.get("player1Id").asLong() == p1 || x.get("player2Id").asLong() == p1)).findFirst().orElseThrow();
        assertThat(ids(hand(league, next, playerById(league, p1)).get("heroIds"))).doesNotContain(mine);
    }

    /** A match of several games: what Face-off shows is of the game being played, never the one before. */
    @Test
    void theMatchHeroesAreOfTheGameBeingPlayed(@Autowired JdbcClient jdbc) {
        Setup s = announced();
        League league = s.league();
        JsonNode first = seriesOf(start(s)).get(0);
        jdbc.sql("update tournament_series set wins_needed = 2 where id = :s").param("s", first.get("id").asLong()).update();
        Player p1 = playerById(league, first.get("player1Id").asLong());
        Player p2 = playerById(league, first.get("player2Id").asLong());
        long mine = ids(hand(league, first, p1).get("heroIds")).get(0);
        long theirs = ids(hand(league, first, p2).get("heroIds")).get(0);
        pick(league, first, p1, mine);
        pick(league, first, p2, theirs);
        JsonNode one = faceOff(league, first, p1.token());
        assertThat(one.get("game").asInt()).isEqualTo(1);
        assertThat(one.get("hero1").asLong()).isEqualTo(mine);

        Map<String, Object> body = new HashMap<>();
        body.put("role", first.get("role").asString());
        body.put("player1Id", p1.userId());
        body.put("character1Id", mine);
        body.put("player2Id", p2.userId());
        body.put("character2Id", theirs);
        body.put("winnerId", p1.userId());
        body.put("score1", 3);
        body.put("score2", 1);
        body.put("seriesId", first.get("id").asLong());
        assertThat(saveMatch(league, body, league.adminToken(), UUID.randomUUID())).hasStatus(201);

        JsonNode two = faceOff(league, first, p1.token());
        assertThat(two.get("game").asInt()).isEqualTo(2);
        assertThat(two.get("picked1").asBoolean()).isFalse();
        assertThat(two.get("hero1").isNull()).isTrue();
        assertThat(two.get("hero2").isNull()).isTrue();
    }
}
