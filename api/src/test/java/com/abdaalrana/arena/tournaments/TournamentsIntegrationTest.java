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

    /** Announcing takes nothing: the title and format are drawn, and there is no deadline. */
    private Map<String, Object> joinByTomorrow() {
        return Map.of();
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

    /** Two more new titles, won by b, after the first one: three new titles, and then its fight. */
    private void newTitleBetween(League league) {
        for (int i = 0; i < 2; i++) {
            JsonNode t = announce(league);
            assertThat(t.get("defenderUserId").isNull()).isTrue();
            playOut(league, t, league.b());
        }
    }

    /** The holds of one title, current first. */
    private List<JsonNode> holdsOf(League league, long titleId) {
        List<JsonNode> out = new ArrayList<>();
        holds(league).forEach(h -> {
            if (h.get("titleId").asLong() == titleId) out.add(h);
        });
        return out;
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
    void playersJoinAndLeaveUntilItStarts() {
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

        // No deadline (user decision 2026-12-17): a month on, entries are still open until the admin starts it.
        clock.advance(Duration.ofDays(31));
        assertThat(postJson(base(league) + "/" + id + "/join", Map.of(), league.c().token())).hasStatusOk();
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

        // After three new titles, the draw brings the held title back: a defends it and is in without joining.
        newTitleBetween(league);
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
        List<JsonNode> its = holdsOf(league, titleId);
        assertThat(its).hasSize(2);
        assertThat(its.get(0).get("userId").asLong()).isEqualTo(league.b().userId());
        assertThat(its.get(0).get("until").isNull()).isTrue();
        assertThat(its.get(1).get("userId").asLong()).isEqualTo(league.a().userId());
        assertThat(its.get(1).get("until").isNull()).isFalse();
    }

    @Test
    void winningYourOwnTitleAgainIsADefence() {
        League league = newLeague();
        JsonNode first = playOut(league, announce(league), league.a());
        newTitleBetween(league);
        random.nextDoubles(0.0);
        random.nextInts(0);
        JsonNode rematch = announce(league);
        assertThat(rematch.get("titleId").asLong()).isEqualTo(first.get("titleId").asLong());
        playOut(league, rematch, league.a());

        List<JsonNode> held = holdsOf(league, first.get("titleId").asLong());
        assertThat(held).hasSize(1);
        assertThat(held.get(0).get("defences").asInt()).isEqualTo(1);
    }

    @Test
    void aCancelledTitleFightKeepsTheTurnAndALeaverCantDefend() {
        League league = newLeague();
        JsonNode first = playOut(league, announce(league), league.a());
        newTitleBetween(league);
        // A title fight, cancelled: it doesn't count, the next is still the title fight.
        JsonNode fight = announce(league);
        assertThat(fight.get("defenderUserId").asLong()).isEqualTo(league.a().userId());
        act(league, fight, "cancel", league.adminToken());
        JsonNode again = announce(league);
        assertThat(again.get("titleId").asLong()).isEqualTo(first.get("titleId").asLong());
        act(league, again, "cancel", league.adminToken());
        // Every holder left the league: nobody can defend, so a new title.
        sql.sql("update league_members set active = false where league_id = :l and user_id in (:u)")
                .param("l", league.id()).param("u", List.of(league.a().userId(), league.b().userId())).update();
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
    void aDayAfterOneEndsTheNextIsAnnouncedWithItsPlayersIn(@Autowired TournamentService service, @Autowired TournamentEngine engine) {
        League league = newLeague();
        JsonNode t = announce(league);
        for (Player p : List.of(league.a(), league.b())) act(league, t, "join", p.token());
        act(league, t, "start", league.adminToken());
        MvcTestResult crowned = postJson(base(league) + "/" + t.get("id").asLong() + "/crown", Map.of("championId", league.a().userId()),
                league.adminToken());
        assertThat(crowned).hasStatusOk();
        // The app counts down to its start: a day after this one ended (it's announced an hour before that).
        JsonNode ended = read(get(base(league) + "/" + t.get("id").asLong(), null));
        assertThat(java.time.Instant.parse(read(get(base(league) + "/next", null)).get("at").asString()))
                .isEqualTo(java.time.Instant.parse(ended.get("endedAt").asString()).plus(java.time.Duration.ofDays(1)));
        // Its own job is still to come: nothing is overdue.
        assertThat(engine.overdue(league.id())).isEmpty();
        // Overdue (the job couldn't announce it): no countdown, and the server catches it up when it starts.
        clock.advance(java.time.Duration.ofHours(26));
        assertThat(read(get(base(league) + "/next", null)).get("at").isNull()).isTrue();
        assertThat(engine.overdue(league.id())).contains(t.get("id").asLong());

        // The job that runs a day later (TournamentEngine.scheduleNext): a new surprise, the same players in.
        service.announceNext(league.id(), t.get("id").asLong());
        JsonNode list = read(get(base(league), null));
        JsonNode next = list.get(0);
        assertThat(next.get("id").asLong()).isNotEqualTo(t.get("id").asLong());
        assertThat(next.get("status").asString()).isEqualTo("announced");
        assertThat(next.get("format").asString()).isNotEqualTo(t.get("format").asString());
        assertThat(entrants(next)).contains(league.a().userId(), league.b().userId());

        // While it's open there's nothing to count down to, and nothing overdue.
        assertThat(read(get(base(league) + "/next", null)).get("at").isNull()).isTrue();
        assertThat(engine.overdue(league.id())).isEmpty();

        // Run twice (a retry), or with a tournament already open: nothing more.
        service.announceNext(league.id(), t.get("id").asLong());
        assertThat(read(get(base(league), null)).size()).isEqualTo(list.size());

        // It starts by itself an hour after it was announced, with whoever is in; not before.
        assertThat(next.get("startsAt").isNull()).isFalse();
        service.autoStart(league.id(), next.get("id").asLong());
        assertThat(read(get(base(league) + "/" + next.get("id").asLong(), null)).get("status").asString()).isEqualTo("announced");
        clock.advance(java.time.Duration.ofMinutes(61));
        service.autoStart(league.id(), next.get("id").asLong());
        JsonNode started = read(get(base(league) + "/" + next.get("id").asLong(), null));
        assertThat(started.get("status").asString()).isEqualTo("live");
        assertThat(started.get("series").size()).isPositive();
        // Again (a retry): nothing.
        service.autoStart(league.id(), next.get("id").asLong());
    }

    @Test
    void theAdminAnnouncesTheNextOneWithoutWaitingOutTheBreak(@Autowired TournamentService service) {
        League league = newLeague();
        JsonNode t = announce(league);
        for (Player p : List.of(league.a(), league.b())) act(league, t, "join", p.token());
        act(league, t, "start", league.adminToken());
        assertThat(postJson(base(league) + "/" + t.get("id").asLong() + "/crown", Map.of("championId", league.a().userId()), league.adminToken()))
                .hasStatusOk();
        // The break has a day to run: the app counts down.
        assertThat(read(get(base(league) + "/next", null)).get("at").isNull()).isFalse();

        // Only the admin; then it's announced as Arena would have: the same players in, starting by itself in an hour.
        assertThat(postJson(base(league) + "/next", Map.of(), league.a().token())).hasStatus(403);
        MvcTestResult now = postJson(base(league) + "/next", Map.of(), league.adminToken());
        assertThat(now).hasStatus(201);
        JsonNode next = read(now);
        assertThat(next.get("id").asLong()).isNotEqualTo(t.get("id").asLong());
        assertThat(next.get("status").asString()).isEqualTo("announced");
        assertThat(entrants(next)).contains(league.a().userId(), league.b().userId());
        assertThat(java.time.Instant.parse(next.get("startsAt").asString()))
                .isBetween(clock.instant().plus(java.time.Duration.ofMinutes(59)), clock.instant().plus(java.time.Duration.ofMinutes(61)));
        assertThat(read(get(base(league) + "/next", null)).get("at").isNull()).isTrue();

        // Once is enough: a second press while it's open is refused, and the job left over from the break does nothing.
        assertError(postJson(base(league) + "/next", Map.of(), league.adminToken()), 409, "TOURNAMENT_OPEN");
        int size = read(get(base(league), null)).size();
        clock.advance(java.time.Duration.ofHours(23));
        service.announceNext(league.id(), t.get("id").asLong());
        assertThat(read(get(base(league), null)).size()).isEqualTo(size);
    }

    @Test
    void threeNewTitlesThenATitleFight() {
        League league = newLeague();
        // Three tournaments in a row for a new title, each a different one, whoever holds what.
        List<JsonNode> fresh = new java.util.ArrayList<>();
        for (Player winner : List.of(league.a(), league.b(), league.b())) {
            JsonNode t = announce(league);
            assertThat(t.get("defenderUserId").isNull()).isTrue();
            assertThat(fresh).noneMatch(x -> x.get("titleId").asLong() == t.get("titleId").asLong());
            fresh.add(t);
            playOut(league, t, winner);
        }
        JsonNode first = fresh.get(0);

        // Then a title fight: the title that has waited longest comes back, with its holder defending it.
        JsonNode fight = announce(league);
        assertThat(fight.get("titleId").asLong()).isEqualTo(first.get("titleId").asLong());
        assertThat(fight.get("defenderUserId").asLong()).isEqualTo(league.a().userId());
        playOut(league, fight, league.b());

        // Then three new titles again, and only then the next fight.
        for (int i = 0; i < 3; i++) {
            JsonNode t = announce(league);
            assertThat(t.get("defenderUserId").isNull()).isTrue();
            fresh.add(t);
            playOut(league, t, league.a());
        }
        assertThat(announce(league).get("defenderUserId").isNull()).isFalse();
        // Retired titles are never drawn.
        for (JsonNode t : fresh) {
            assertThat(sql.sql("select retired_at is null from titles where id = :id").param("id", t.get("titleId").asLong())
                    .query(Boolean.class).single()).isTrue();
        }
    }

    @Test
    void yourPlayedTournamentsAreOnlyFinishedOnesYouWereIn() {
        League league = newLeague();
        JsonNode won = playOut(league, announce(league), league.a());
        JsonNode open = announce(league);
        JsonNode played = read(get("/v1/me/leagues/" + league.id() + "/tournaments/played", league.a().token()));
        assertThat(played.size()).isEqualTo(1);
        assertThat(played.get(0).get("id").asLong()).isEqualTo(won.get("id").asLong());
        assertThat(read(get("/v1/me/leagues/" + league.id() + "/tournaments/played", league.c().token())).size()).isZero();
        assertThat(get("/v1/me/leagues/" + league.id() + "/tournaments/played", null)).hasStatus(401);
        assertThat(open.get("status").asString()).isEqualTo("announced");
    }

    @Test
    void theNextKindIsAFightAfterThreeNewTitles() {
        League league = newLeague();
        for (Player winner : List.of(league.a(), league.b(), league.a())) {
            JsonNode next = read(get(base(league) + "/next", null));
            assertThat(next.get("kind").asString()).isEqualTo("new");
            // A new title stays a surprise.
            for (String field : List.of("titleId", "title", "defenderUserId")) assertThat(next.get(field).isNull()).isTrue();
            playOut(league, announce(league), winner);
        }
        JsonNode next = read(get(base(league) + "/next", null));
        assertThat(next.get("kind").asString()).isEqualTo("fight");
        // It names the title and its defender early, and that's the one Arena then announces.
        JsonNode fight = announce(league);
        assertThat(next.get("titleId").asLong()).isEqualTo(fight.get("titleId").asLong());
        assertThat(next.get("title").asString()).isEqualTo(fight.get("title").asString());
        assertThat(next.get("defenderUserId").asLong()).isEqualTo(fight.get("defenderUserId").asLong());
        // And after the fight, a new title again.
        playOut(league, fight, league.b());
        assertThat(read(get(base(league) + "/next", null)).get("kind").asString()).isEqualTo("new");
    }
}
