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

    private JsonNode faceOff(League league, JsonNode series, String token) {
        MvcTestResult r = get(mlbb(league) + "/series/" + series.get("id").asLong() + "/face-off", token);
        assertThat(r).hasStatusOk();
        return read(r);
    }

    @Test
    void bansAreSetBeforeTheStartAndNeverDealt() {
        Setup s = announced();
        League league = s.league();
        String bans = mlbb(league) + "/tournaments/" + s.tournamentId() + "/bans";
        List<Long> banned = new ArrayList<>();
        for (CharacterEntity c : characters.findByGameIdOrderByNameAsc("mlbb")) {
            if (c.isActive() && banned.size() < 40) banned.add(c.getId());
        }
        assertThat(putJson(bans, Map.of("heroIds", banned), league.a().token())).hasStatus(403);
        assertThat(putJson(bans, Map.of("heroIds", banned), league.adminToken())).hasStatusOk();
        assertThat(ids(read(get(bans, null)).get("heroIds"))).containsExactlyInAnyOrderElementsOf(banned);

        JsonNode t = start(s);
        assertError(putJson(bans, Map.of("heroIds", List.of()), league.adminToken()), 409, "TOURNAMENT_STARTED");
        for (JsonNode series : seriesOf(t)) {
            JsonNode f = faceOff(league, series, league.adminToken());
            assertThat(List.of(f.get("hero1").asLong(), f.get("hero2").asLong())).doesNotContainAnyElementsOf(banned);
        }
    }

    @Test
    void eachPlayerIsDealtOneHeroOfTheRoundsRoleAndFaceOffRevealsBoth() {
        Setup s = announced();
        League league = s.league();
        JsonNode series = seriesOf(start(s)).get(0);
        String role = series.get("role").asString();
        assertThat(get(mlbb(league) + "/series/" + series.get("id").asLong() + "/face-off", null)).hasStatus(401);

        JsonNode f = faceOff(league, series, league.a().token());
        for (String k : List.of("hero1", "hero2")) {
            CharacterEntity c = characters.findById(f.get(k).asLong()).orElseThrow();
            assertThat(role.equalsIgnoreCase(c.getPrimaryRole()) || role.equalsIgnoreCase(c.getSecondaryRole())).isTrue();
        }
        // Dealt once: everyone sees the same two heroes.
        JsonNode again = faceOff(league, series, league.adminToken());
        assertThat(again.get("hero1").asLong()).isEqualTo(f.get("hero1").asLong());
        assertThat(again.get("hero2").asLong()).isEqualTo(f.get("hero2").asLong());
        // The old hand and lock endpoints are gone.
        assertThat(get(mlbb(league) + "/series/" + series.get("id").asLong() + "/hand", league.a().token()).getResponse().getStatus())
                .isIn(404, 405);
    }

    @Test
    void aTournamentMatchPlaysTheDealtHeroesAndAPlayedHeroIsNotDealtAgain() {
        Setup s = announced();
        League league = s.league();
        List<JsonNode> all = seriesOf(start(s));
        JsonNode first = all.get(0);
        long p1 = first.get("player1Id").asLong();
        long p2 = first.get("player2Id").asLong();
        JsonNode f = faceOff(league, first, league.adminToken());
        long mine = f.get("hero1").asLong();
        long theirs = f.get("hero2").asLong();
        long other = characters.findByGameIdOrderByNameAsc("mlbb").stream().map(CharacterEntity::getId)
                .filter(id -> id != mine && id != theirs).findFirst().orElseThrow();

        Map<String, Object> body = new HashMap<>();
        body.put("role", first.get("role").asString());
        body.put("player1Id", p1);
        body.put("player2Id", p2);
        body.put("character1Id", other);
        body.put("character2Id", theirs);
        body.put("winnerId", p1);
        body.put("score1", 2);
        body.put("score2", 0);
        body.put("seriesId", first.get("id").asLong());
        assertError(saveMatch(league, body, league.adminToken(), UUID.randomUUID()), 400, "NOT_THE_DEALT_HERO");
        body.put("character1Id", mine);
        assertThat(saveMatch(league, body, league.adminToken(), UUID.randomUUID())).hasStatus(201);

        // p1's next game in the same round (same role) deals a different hero.
        JsonNode next = all.stream().filter(x -> x.get("round").asInt() == first.get("round").asInt() && x != first
                && (x.get("player1Id").asLong() == p1 || x.get("player2Id").asLong() == p1)).findFirst().orElseThrow();
        JsonNode nf = faceOff(league, next, league.adminToken());
        long p1Next = nf.get("player1Id").asLong() == p1 ? nf.get("hero1").asLong() : nf.get("hero2").asLong();
        assertThat(p1Next).isNotEqualTo(mine);
    }
}
