package com.abdaalrana.arena.games.mlbb.tournaments;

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
        MvcTestResult r = postJson(tournaments(league), Map.of("joinBy", clock.instant().plus(Duration.ofDays(1)).toString(),
                "format", "round_robin"), league.adminToken());
        assertThat(r).hasStatus(201);
        long id = read(r).get("id").asLong();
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

    @Test
    void bansAreSetBeforeTheStartAndNeverDealt() {
        Setup s = announced();
        League league = s.league();
        String bans = mlbb(league) + "/tournaments/" + s.tournamentId() + "/bans";
        // Ban every Fighter and Mage but one of each, so a dealt hand would almost surely hit a ban.
        List<Long> banned = new ArrayList<>();
        for (CharacterEntity c : characters.findByGameIdOrderByNameAsc("mlbb")) {
            if (c.isActive() && banned.size() < 40) banned.add(c.getId());
        }
        assertThat(putJson(bans, Map.of("heroIds", banned), league.a().token())).hasStatus(403);
        MvcTestResult set = putJson(bans, Map.of("heroIds", banned), league.adminToken());
        assertThat(set).hasStatusOk();
        assertThat(ids(read(get(bans, null)).get("heroIds"))).containsExactlyInAnyOrderElementsOf(banned);

        JsonNode t = start(s);
        assertError(putJson(bans, Map.of("heroIds", List.of()), league.adminToken()), 409, "TOURNAMENT_STARTED");
        for (JsonNode series : seriesOf(t)) {
            Player p1 = playerById(league, series.get("player1Id").asLong());
            assertThat(ids(hand(league, series, p1).get("heroIds"))).hasSize(3).doesNotContainAnyElementsOf(banned);
        }
    }

    @Test
    void aHandIsThreeHeroesOfTheRoundsRoleAndOnlyItsOwnerSeesIt() {
        Setup s = announced();
        League league = s.league();
        JsonNode t = start(s);
        JsonNode series = seriesOf(t).get(0);
        String role = series.get("role").asString();
        Player p1 = playerById(league, series.get("player1Id").asLong());
        Player p2 = playerById(league, series.get("player2Id").asLong());
        Player third = List.of(league.a(), league.b(), league.c()).stream().filter(p -> p != p1 && p != p2).findFirst().orElseThrow();

        JsonNode h = hand(league, series, p1);
        assertThat(ids(h.get("heroIds"))).hasSize(3).doesNotHaveDuplicates().allSatisfy(id -> {
            CharacterEntity c = characters.findById(id).orElseThrow();
            assertThat(role.equalsIgnoreCase(c.getPrimaryRole()) || role.equalsIgnoreCase(c.getSecondaryRole())).isTrue();
        });
        // Looking again shows the same hand.
        assertThat(ids(hand(league, series, p1).get("heroIds"))).isEqualTo(ids(h.get("heroIds")));
        assertError(get(mlbb(league) + "/series/" + series.get("id").asLong() + "/hand", third.token()), 403, "NOT_YOUR_MATCH");
        assertThat(get(mlbb(league) + "/series/" + series.get("id").asLong() + "/hand", null)).hasStatus(401);
    }

    @Test
    void lockingRevealsBothHeroesOnlyWhenBothHaveLocked() {
        Setup s = announced();
        League league = s.league();
        JsonNode series = seriesOf(start(s)).get(0);
        String base = mlbb(league) + "/series/" + series.get("id").asLong();
        Player p1 = playerById(league, series.get("player1Id").asLong());
        Player p2 = playerById(league, series.get("player2Id").asLong());
        long h1 = hand(league, series, p1).get("heroIds").get(1).asLong();
        long h2 = hand(league, series, p2).get("heroIds").get(2).asLong();

        // Both hands come from the same role and may overlap, so use a hero that's surely not in p1's.
        List<Long> p1Hand = ids(hand(league, series, p1).get("heroIds"));
        long notMine = characters.findByGameIdOrderByNameAsc("mlbb").stream().map(CharacterEntity::getId)
                .filter(id -> !p1Hand.contains(id)).findFirst().orElseThrow();
        assertError(postJson(base + "/hand/lock", Map.of("heroId", notMine), p1.token()), 400, "NOT_IN_HAND");
        JsonNode locked = read(postJson(base + "/hand/lock", Map.of("heroId", h1), p1.token()));
        assertThat(locked.get("lockedHeroId").asLong()).isEqualTo(h1);
        assertThat(locked.get("opponentLocked").asBoolean()).isFalse();

        JsonNode face = read(get(base + "/face-off", p2.token()));
        assertThat(face.get("pick1").isNull()).isTrue(); // a lone lock stays hidden
        assertThat(face.get("locked1").asBoolean()).isTrue();
        assertThat(face.get("locked2").asBoolean()).isFalse();
        // Nobody ever gets another player's hand, before or after the locks.
        assertThat(face.has("hand1")).isFalse();
        assertThat(face.has("hand2")).isFalse();

        assertThat(postJson(base + "/hand/lock", Map.of("heroId", h2), p2.token())).hasStatusOk();
        assertThat(hand(league, series, p1).get("opponentLocked").asBoolean()).isTrue();
        face = read(get(base + "/face-off", league.adminToken()));
        assertThat(face.get("pick1").asLong()).isEqualTo(h1);
        assertThat(face.get("pick2").asLong()).isEqualTo(h2);
    }

    @Test
    void aTournamentMatchPlaysTheLockedHeroesAndAUsedHeroIsNotDealtAgain() {
        Setup s = announced();
        League league = s.league();
        List<JsonNode> all = seriesOf(start(s));
        JsonNode first = all.get(0);
        long p1 = first.get("player1Id").asLong();
        long p2 = first.get("player2Id").asLong();
        Player one = playerById(league, p1);
        Player two = playerById(league, p2);
        String base = mlbb(league) + "/series/" + first.get("id").asLong();
        long mine = hand(league, first, one).get("heroIds").get(0).asLong();
        long other = hand(league, first, one).get("heroIds").get(1).asLong();
        long theirs = hand(league, first, two).get("heroIds").get(0).asLong();

        Map<String, Object> body = new HashMap<>();
        body.put("role", first.get("role").asString());
        body.put("player1Id", p1);
        body.put("player2Id", p2);
        body.put("character1Id", mine);
        body.put("character2Id", theirs);
        body.put("winnerId", p1);
        body.put("score1", 2);
        body.put("score2", 0);
        body.put("seriesId", first.get("id").asLong());
        // Nobody has locked: it can't be played yet.
        assertError(saveMatch(league, body, league.adminToken(), UUID.randomUUID()), 409, "HEROES_NOT_LOCKED");

        assertThat(postJson(base + "/hand/lock", Map.of("heroId", mine), one.token())).hasStatusOk();
        assertThat(postJson(base + "/hand/lock", Map.of("heroId", theirs), two.token())).hasStatusOk();
        JsonNode face = read(get(base + "/face-off", league.adminToken()));
        assertThat(face.get("pick1").asLong()).isEqualTo(mine);
        assertThat(face.get("pick2").asLong()).isEqualTo(theirs);

        // Another hero from the same hand isn't the locked one.
        body.put("character1Id", other);
        assertError(saveMatch(league, body, league.adminToken(), UUID.randomUUID()), 400, "NOT_THE_LOCKED_HERO");
        body.put("character1Id", mine);
        assertThat(saveMatch(league, body, league.adminToken(), UUID.randomUUID())).hasStatus(201);
        // Locks can't change once the match has started.
        assertError(postJson(base + "/hand/lock", Map.of("heroId", other), one.token()), 409, "SERIES_STARTED");

        // p1's next game in the same round (same role) doesn't deal the hero p1 just played.
        JsonNode next = all.stream().filter(x -> x.get("round").asInt() == first.get("round").asInt() && x != first
                && (x.get("player1Id").asLong() == p1 || x.get("player2Id").asLong() == p1)).findFirst().orElseThrow();
        assertThat(ids(hand(league, next, one).get("heroIds"))).doesNotContain(mine);
    }
}
