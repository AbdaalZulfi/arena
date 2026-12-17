package com.abdaalrana.arena.tournaments;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.users.UserRole;

class TournamentsIntegrationTest extends IntegrationTest {

    private static String base(League league) {
        return "/v1/leagues/" + league.id() + "/tournaments";
    }

    private Map<String, Object> joinByTomorrow() {
        return Map.of("joinBy", clock.instant().plus(Duration.ofDays(1)).toString());
    }

    private JsonNode announce(League league) {
        MvcTestResult r = postJson(base(league), joinByTomorrow(), league.adminToken());
        assertThat(r).hasStatus(201);
        return read(r);
    }

    private JsonNode act(League league, JsonNode t, String action, String token) {
        MvcTestResult r = postJson(base(league) + "/" + t.get("id").asLong() + "/" + action, Map.of(), token);
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private MvcTestResult crown(League league, JsonNode t, Player champion) {
        return postJson(base(league) + "/" + t.get("id").asLong() + "/crown", Map.of("championId", champion.userId()),
                league.adminToken());
    }

    private static List<Long> entrants(JsonNode t) {
        List<Long> ids = new ArrayList<>();
        t.get("entries").forEach(e -> ids.add(e.get("userId").asLong()));
        return ids;
    }

    /** a and b join, the admin starts it and crowns the winner. */
    private JsonNode playOut(League league, JsonNode t, Player winner) {
        for (Player p : List.of(league.a(), league.b())) {
            if (!entrants(t).contains(p.userId())) t = act(league, t, "join", p.token());
        }
        act(league, t, "start", league.adminToken());
        MvcTestResult r = crown(league, t, winner);
        assertThat(r).hasStatusOk();
        return read(r);
    }

    private JsonNode holds(League league) {
        MvcTestResult r = get("/v1/leagues/" + league.id() + "/titles", null);
        assertThat(r).hasStatusOk();
        return read(r);
    }

    @Test
    void theAdminAnnouncesAndTheServerDrawsTheTitle() {
        League league = newLeague();
        JsonNode t = announce(league);
        assertThat(t.get("status").asString()).isEqualTo("announced");
        assertThat(t.get("title").asString()).isNotBlank();
        assertThat(t.get("defenderUserId").isNull()).isTrue();
        assertThat(t.get("entries").size()).isZero();

        // Guests can read it.
        MvcTestResult list = get(base(league), null);
        assertThat(list).hasStatusOk();
        assertThat(read(list).get(0).get("id").asLong()).isEqualTo(t.get("id").asLong());

        // Only one open tournament at a time; players can't announce.
        assertError(postJson(base(league), joinByTomorrow(), league.adminToken()), 409, "TOURNAMENT_OPEN");
        assertThat(postJson(base(league), joinByTomorrow(), league.a().token())).hasStatus(403);
    }

    @Test
    void joinByMustBeAheadButNotTooFar() {
        League league = newLeague();
        assertError(postJson(base(league), Map.of("joinBy", clock.instant().minusSeconds(60).toString()),
                league.adminToken()), 400, "BAD_JOIN_BY");
        assertError(postJson(base(league), Map.of("joinBy", clock.instant().plus(Duration.ofDays(31)).toString()),
                league.adminToken()), 400, "BAD_JOIN_BY");
        Instant joinBy = clock.instant().plus(Duration.ofDays(2));
        assertError(postJson(base(league), Map.of("joinBy", joinBy.toString(), "startsAt", joinBy.minusSeconds(60).toString()),
                league.adminToken()), 400, "BAD_STARTS_AT");
    }

    @Test
    void playersJoinAndLeaveUntilEntriesClose() {
        League league = newLeague();
        JsonNode t = announce(league);
        t = act(league, t, "join", league.a().token());
        t = act(league, t, "join", league.b().token());
        t = act(league, t, "join", league.b().token()); // twice is fine
        assertThat(entrants(t)).containsExactly(league.a().userId(), league.b().userId());
        t = act(league, t, "leave", league.a().token());
        assertThat(entrants(t)).containsExactly(league.b().userId());

        String id = t.get("id").asString();
        String outsider = accessToken(createUser(UserRole.PLAYER));
        assertError(postJson(base(league) + "/" + id + "/join", Map.of(), outsider), 403, "NOT_A_MEMBER");
        assertThat(postJson(base(league) + "/" + id + "/join", Map.of(), null)).hasStatus(401);

        clock.advance(Duration.ofDays(2));
        assertError(postJson(base(league) + "/" + id + "/join", Map.of(), league.c().token()), 409, "ENTRIES_CLOSED");
    }

    @Test
    void startingNeedsTwoPlayersAndLocksEntries() {
        League league = newLeague();
        JsonNode t = announce(league);
        String id = t.get("id").asString();
        act(league, t, "join", league.a().token());
        assertError(postJson(base(league) + "/" + id + "/start", Map.of(), league.adminToken()), 409, "TOO_FEW_PLAYERS");
        act(league, t, "join", league.b().token());
        assertThat(postJson(base(league) + "/" + id + "/start", Map.of(), league.a().token())).hasStatus(403);
        JsonNode live = act(league, t, "start", league.adminToken());
        assertThat(live.get("status").asString()).isEqualTo("live");
        assertError(postJson(base(league) + "/" + id + "/join", Map.of(), league.c().token()), 409, "WRONG_STATUS");
        assertError(crown(league, t, league.c()), 400, "NOT_AN_ENTRANT");
    }

    @Test
    void theChampionTakesTheTitleAndCanBeStrippedOfItWhenItComesBack() {
        League league = newLeague();
        JsonNode first = playOut(league, announce(league), league.a());
        assertThat(first.get("status").asString()).isEqualTo("finished");
        assertThat(first.get("championUserId").asLong()).isEqualTo(league.a().userId());
        long titleId = first.get("titleId").asLong();

        JsonNode held = holds(league);
        assertThat(held.size()).isEqualTo(1);
        assertThat(held.get(0).get("userId").asLong()).isEqualTo(league.a().userId());
        assertThat(held.get(0).get("until").isNull()).isTrue();

        // The draw brings the held title back: a defends it and is in without joining.
        random.nextDoubles(0.0);
        random.nextInts(0);
        JsonNode rematch = announce(league);
        assertThat(rematch.get("titleId").asLong()).isEqualTo(titleId);
        assertThat(rematch.get("defenderUserId").asLong()).isEqualTo(league.a().userId());
        assertThat(entrants(rematch)).containsExactly(league.a().userId());
        // The holder is dragged in: no backing out.
        assertError(postJson(base(league) + "/" + rematch.get("id").asLong() + "/leave", Map.of(), league.a().token()), 409,
                "DEFENDER_CANT_LEAVE");

        // b wins it: a is stripped of the title.
        playOut(league, rematch, league.b());
        held = holds(league);
        assertThat(held.size()).isEqualTo(2);
        assertThat(held.get(0).get("userId").asLong()).isEqualTo(league.b().userId());
        assertThat(held.get(0).get("until").isNull()).isTrue();
        assertThat(held.get(1).get("userId").asLong()).isEqualTo(league.a().userId());
        assertThat(held.get(1).get("until").isNull()).isFalse();
    }

    @Test
    void winningYourOwnTitleAgainIsADefence() {
        League league = newLeague();
        JsonNode first = playOut(league, announce(league), league.a());
        random.nextDoubles(0.0);
        random.nextInts(0);
        JsonNode rematch = announce(league);
        assertThat(rematch.get("titleId").asLong()).isEqualTo(first.get("titleId").asLong());
        playOut(league, rematch, league.a());

        JsonNode held = holds(league);
        assertThat(held.size()).isEqualTo(1);
        assertThat(held.get(0).get("defences").asInt()).isEqualTo(1);
    }

    @Test
    void aNewTitleIsDrawnWhenNoneComesBack() {
        League league = newLeague();
        JsonNode first = playOut(league, announce(league), league.a());
        random.nextDoubles(0.99);
        JsonNode next = announce(league);
        assertThat(next.get("titleId").asLong()).isNotEqualTo(first.get("titleId").asLong());
        assertThat(next.get("defenderUserId").isNull()).isTrue();
    }

    @Test
    void cancellingAwardsNothing() {
        League league = newLeague();
        JsonNode t = announce(league);
        act(league, t, "join", league.a().token());
        JsonNode cancelled = act(league, t, "cancel", league.adminToken());
        assertThat(cancelled.get("status").asString()).isEqualTo("cancelled");
        assertThat(holds(league).size()).isZero();
        assertError(postJson(base(league) + "/" + t.get("id").asString() + "/cancel", Map.of(), league.adminToken()),
                409, "TOURNAMENT_CLOSED");
        // A new one can be announced straight away.
        announce(league);
    }

    @Test
    void announcingChangesTheLeagueVersion() {
        League league = newLeague();
        long before = bootstrap(league.id()).get("core").get("version").asLong();
        announce(league);
        assertThat(bootstrap(league.id()).get("core").get("version").asLong()).isGreaterThan(before);
    }

    @Test
    void whenEntriesCloseItStartsWithTwoPlayersOrIsCancelled(@Autowired TournamentService service) {
        League league = newLeague();
        JsonNode t = announce(league);
        act(league, t, "join", league.a().token());
        act(league, t, "join", league.b().token());
        League other = newLeague();
        JsonNode lonely = announce(other);
        act(other, lonely, "join", other.a().token());

        // Not yet due: nothing changes.
        service.autoStartDue();
        assertThat(read(get(base(league) + "/" + t.get("id").asLong(), null)).get("status").asString()).isEqualTo("announced");

        clock.advance(Duration.ofDays(2));
        assertThat(service.autoStartDue()).isGreaterThanOrEqualTo(2);
        JsonNode started = read(get(base(league) + "/" + t.get("id").asLong(), null));
        assertThat(started.get("status").asString()).isEqualTo("live");
        assertThat(started.get("series").size()).isGreaterThan(0);
        assertThat(read(get(base(other) + "/" + lonely.get("id").asLong(), null)).get("status").asString()).isEqualTo("cancelled");
    }
}
