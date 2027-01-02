package com.abdaalrana.arena.reminders;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.notifications.PushMessage;
import com.abdaalrana.arena.support.IntegrationTest;

/** Reminders (PLAN.md 3.10): the right person, once, in the evening, and silence for everyone else. */
class ReminderIntegrationTest extends IntegrationTest {

    private static final ZoneId ZONE = ZoneId.of("Asia/Riyadh");

    @Autowired
    private ReminderService reminders;

    @Autowired
    private JdbcClient jdbc;

    @BeforeEach
    void clearPushes() {
        pushes.clear();
    }

    // ------------------------------------------------------------------ fixture

    private ZonedDateTime local() {
        return clock.instant().atZone(ZONE);
    }

    /** Moves the clock forward to the next time it's this hour in Riyadh (at least a day ahead with days). */
    private void goTo(int hour, int minute, int days) {
        ZonedDateTime now = local();
        ZonedDateTime to = now.withHour(hour).withMinute(minute).withSecond(0).plusDays(days);
        if (!to.isAfter(now)) to = to.plusDays(1);
        clock.advance(Duration.between(now, to));
    }

    private void goTo(DayOfWeek day, int hour) {
        goTo(hour, 0, 0);
        while (local().getDayOfWeek() != day) clock.advance(Duration.ofDays(1));
    }

    private static String base(League league) {
        return "/v1/leagues/" + league.id() + "/tournaments";
    }

    /** A live round robin with all three players, started now. */
    private JsonNode live(League league) {
        String path = base(league) + "/" + announceTournament(league, "round_robin");
        for (Player p : List.of(league.a(), league.b(), league.c())) assertThat(postJson(path + "/join", Map.of(), p.token())).hasStatusOk();
        MvcTestResult started = postJson(path + "/start", Map.of(), league.adminToken());
        assertThat(started).hasStatusOk();
        return read(started);
    }

    private JsonNode between(JsonNode t, Player x, Player y, int nth) {
        int seen = 0;
        for (JsonNode s : t.get("series")) {
            List<Long> pair = List.of(s.get("player1Id").asLong(), s.get("player2Id").asLong());
            if (pair.contains(x.userId()) && pair.contains(y.userId()) && seen++ == nth) return s;
        }
        throw new IllegalArgumentException();
    }

    /** The game between these two in the Joust's last round, as it is now. */
    private JsonNode lastRound(League league, JsonNode t, Player x, Player y) {
        for (JsonNode s : read(get(base(league) + "/" + t.get("id").asLong(), null)).get("series")) {
            List<Long> pair = List.of(s.get("player1Id").asLong(), s.get("player2Id").asLong());
            if (s.get("stage").asString().equals("joust") && pair.contains(x.userId()) && pair.contains(y.userId())) return s;
        }
        throw new IllegalArgumentException();
    }

    private long pick(League league, JsonNode s, Player p) {
        String path = "/v1/mlbb/leagues/" + league.id() + "/series/" + s.get("id").asLong() + "/hand";
        long hero = read(get(path, p.token())).get("heroIds").get(0).asLong();
        assertThat(postJson(path + "/pick", Map.of("heroId", hero), p.token())).hasStatusOk();
        return hero;
    }

    private void play(League league, JsonNode s, Player winner, Player loser) {
        Map<String, Object> body = new HashMap<>();
        body.put("role", s.get("role").asString());
        body.put("player1Id", winner.userId());
        body.put("player2Id", loser.userId());
        body.put("character1Id", pick(league, s, winner));
        body.put("character2Id", pick(league, s, loser));
        body.put("winnerId", winner.userId());
        body.put("score1", 3);
        body.put("score2", 1);
        body.put("seriesId", s.get("id").asLong());
        assertThat(saveMatch(league, body, league.adminToken(), UUID.randomUUID())).hasStatus(201);
    }

    private List<String> got(Player p) {
        return pushes.to(p.userId()).stream().map(PushMessage::heading).toList();
    }

    private static String name(Player p) {
        return p.user().getName();
    }

    /** Only these kinds of matches stay open, so a test can say exactly what's waiting. */
    private void keepOnly(JsonNode t, JsonNode... series) {
        List<Long> keep = java.util.Arrays.stream(series).map(s -> s.get("id").asLong()).toList();
        jdbc.sql("delete from tournament_series where tournament_id = :t and id not in (:keep)")
                .param("t", t.get("id").asLong()).param("keep", keep).update();
    }

    // ------------------------------------------------------------------ nightly

    @Test
    void atEightEachPlayerHearsOnlyWhatIsWaitingOnThem() {
        League league = newLeague();
        goTo(9, 0, 1);
        JsonNode t = live(league);
        JsonNode ab = between(t, league.a(), league.b(), 0);
        JsonNode ac = between(t, league.a(), league.c(), 0);
        keepOnly(t, ab, ac);
        pick(league, ab, league.a());
        pick(league, ab, league.b());
        pick(league, ac, league.a()); // a waits for c
        pushes.clear();

        goTo(19, 59, 0);
        jdbc.sql("insert into reminders (league_id, user_id, kind, subject, sent_at) values (:l, :u, 'pick', :s, now() - interval '9 days')")
                .param("l", league.id()).param("u", league.c().userId()).param("s", ac.get("id").asString()).update(); // c's pick reminder is already done
        reminders.sendDue();
        assertThat(pushes.to(league.a().userId())).isEmpty();

        clock.advance(Duration.ofMinutes(2));
        reminders.sendDue();
        assertThat(got(league.a())).containsExactly("You vs " + name(league.b()) + " is ready");
        assertThat(got(league.b())).containsExactly("You vs " + name(league.a()) + " is ready");
        assertThat(got(league.c())).containsExactly("You vs " + name(league.a()) + ": pick your hero");
        assertThat(pushes.to(league.a().userId()).get(0).path()).isEqualTo("/tournaments/" + t.get("id").asLong() + "?tab=rounds");

        // Once an evening, then again the next one.
        clock.advance(Duration.ofMinutes(1));
        reminders.sendDue();
        assertThat(got(league.a())).hasSize(1);
        clock.advance(Duration.ofDays(1));
        reminders.sendDue();
        assertThat(got(league.a())).hasSize(2);
    }

    @Test
    void waitingOnSomeoneElseOrJustStartedMeansSilence() {
        League league = newLeague();
        goTo(18, 30, 1);
        JsonNode t = live(league);
        JsonNode ab = between(t, league.a(), league.b(), 0);
        keepOnly(t, ab);
        pick(league, ab, league.a());
        pushes.clear();
        goTo(20, 1, 0); // it went live an hour and a half ago: they've just been told
        reminders.sendDue();
        assertThat(got(league.b())).isEmpty();
        clock.advance(Duration.ofDays(1));
        reminders.sendDue();
        assertThat(got(league.a())).isEmpty(); // a has picked: it's on b
        assertThat(got(league.c())).isEmpty(); // c has no open match
        assertThat(got(league.b())).hasSize(1);
    }

    // ------------------------------------------------------------------ pick

    @Test
    void threeHoursAfterYourOpponentPickedYouHearOnceAndNeverAtNight() {
        League league = newLeague();
        goTo(11, 0, 1);
        JsonNode t = live(league);
        JsonNode ab = between(t, league.a(), league.b(), 0);
        JsonNode cb = between(t, league.c(), league.b(), 0);
        keepOnly(t, ab, cb);
        pick(league, ab, league.a());
        pushes.clear();
        clock.advance(Duration.ofHours(2).plusMinutes(55));
        reminders.sendDue();
        assertThat(got(league.b())).isEmpty();
        clock.advance(Duration.ofMinutes(10));
        reminders.sendDue();
        assertThat(got(league.b())).containsExactly(name(league.a()) + " is still waiting on your pick");
        assertThat(pushes.to(league.b().userId()).get(0).body()).isEqualTo("Pick your hero for " + t.get("title").asString() + ".");
        assertThat(got(league.a())).isEmpty();
        clock.advance(Duration.ofHours(3));
        reminders.sendDue();
        assertThat(got(league.b())).hasSize(1); // once per match

        // c picks late in the evening: b's reminder waits for the morning.
        goTo(21, 59, 0);
        pick(league, cb, league.c());
        pushes.clear();
        goTo(2, 0, 0);
        reminders.sendDue();
        assertThat(got(league.b())).isEmpty();
        goTo(10, 1, 0);
        reminders.sendDue();
        assertThat(got(league.b())).containsExactly(name(league.c()) + " is still waiting on your pick");
    }

    @Test
    void neverTwoCloseTogetherAndAtMostTwoADay() {
        League league = newLeague();
        goTo(16, 0, 1);
        JsonNode t = live(league);
        JsonNode ab = between(t, league.a(), league.b(), 0);
        keepOnly(t, ab);
        pick(league, ab, league.a());
        pushes.clear();
        goTo(19, 30, 0);
        reminders.sendDue(); // the pick reminder
        assertThat(got(league.b())).hasSize(1);
        goTo(20, 5, 0);
        reminders.sendDue(); // the evening one would say the same 35 minutes later
        assertThat(got(league.b())).hasSize(1);
    }

    // ------------------------------------------------------------------ quiet and recap

    @Test
    void aQuietLeagueHearsAboutItOncePerSpell() {
        League league = newLeague();
        goTo(20, 30, 1);
        saveOk(league, league.a());
        String day = local().getDayOfWeek().getDisplayName(java.time.format.TextStyle.FULL, java.util.Locale.ENGLISH);
        pushes.clear();
        clock.advance(Duration.ofDays(2));
        reminders.sendDue();
        assertThat(got(league.a())).isEmpty();
        clock.advance(Duration.ofDays(1).plusMinutes(1));
        reminders.sendDue();
        for (Player p : List.of(league.a(), league.b(), league.c())) assertThat(got(p)).contains("Nobody has played since " + day);
        pushes.clear();
        clock.advance(Duration.ofDays(1));
        reminders.sendDue();
        assertThat(got(league.a()).stream().filter(h -> h.startsWith("Nobody"))).isEmpty();
    }

    @Test
    void sundayRecapNamesTheBestAndTheMissing() {
        League league = newLeague();
        goTo(DayOfWeek.FRIDAY, 15);
        for (int i = 0; i < 3; i++) saveOk(league, league.a()); // a beats b each time
        pushes.clear();
        goTo(DayOfWeek.SATURDAY, 18);
        reminders.sendDue();
        assertThat(got(league.a())).isEmpty();
        goTo(DayOfWeek.SUNDAY, 18);
        clock.advance(Duration.ofMinutes(1));
        reminders.sendDue();
        reminders.sendDue();
        for (Player p : List.of(league.a(), league.b(), league.c())) {
            assertThat(pushes.to(p.userId())).singleElement().satisfies(m -> {
                assertThat(m.heading()).isEqualTo("This week: " + name(league.a()) + " on top");
                assertThat(m.body()).isEqualTo("3 wins in 3 matches. Best streak: " + name(league.a()) + ", 3. "
                        + name(league.c()) + " never showed up.");
                assertThat(m.path()).isEqualTo("/stats");
            });
        }
    }

    @Test
    void someoneWithoutALoginGetsNone() {
        League league = newLeague();
        goTo(9, 0, 1);
        JsonNode t = live(league);
        jdbc.sql("update users set username = null, password_hash = null where id = :u").param("u", league.c().userId()).update();
        pushes.clear();
        goTo(20, 1, 0);
        reminders.sendDue();
        assertThat(got(league.c())).isEmpty();
        assertThat(got(league.a())).hasSize(1);
        assertThat(jdbc.sql("select count(*) from reminders where user_id = :u").param("u", league.c().userId()).query(Integer.class).single()).isZero();
        assertThat(t.get("status").asString()).isEqualTo("live");
    }

    // ------------------------------------------------------------------ results and the title in danger

    @Test
    void theOthersHearAResultAndTheHolderIsWarnedOnce() {
        League league = newLeague();
        JsonNode t = live(league);
        JsonNode ab = between(t, league.a(), league.b(), 0);
        JsonNode ac = between(t, league.a(), league.c(), 0);
        JsonNode bc = between(t, league.b(), league.c(), 0);
        keepOnly(t, ab, ac, bc);
        // c holds this title already.
        jdbc.sql("insert into title_holds (league_id, title_id, user_id, tournament_id, since) values (:l, :title, :u, :t, now())")
                .param("l", league.id()).param("title", t.get("titleId").asLong()).param("u", league.c().userId())
                .param("t", t.get("id").asLong()).update();

        pushes.clear();
        play(league, bc, league.b(), league.c());
        assertThat(got(league.a())).containsExactly("♛ " + name(league.b()) + " beat " + name(league.c()));
        assertThat(pushes.to(league.a().userId()).get(0).body()).isEqualTo("1 of 3 played.");
        assertThat(got(league.b())).noneMatch(h -> h.contains(" beat "));
        assertThat(got(league.c())).noneMatch(h -> h.contains(" beat ") || h.contains("your title"));

        play(league, ac, league.a(), league.c());
        play(league, ab, league.a(), league.b());

        // The last round of the Joust: c beats a, so a stays on 2 wins.
        pushes.clear();
        play(league, lastRound(league, t, league.a(), league.c()), league.c(), league.a());
        assertThat(pushes.to(league.b().userId()).stream().map(PushMessage::body)).contains("Last round: 1 of 3 played.");
        assertThat(got(league.c())).noneMatch(h -> h.contains("your title"));

        // b beats c and is on 2 as well: only a vs b is left, and whoever wins it (a or b) takes c's title.
        pushes.clear();
        play(league, lastRound(league, t, league.b(), league.c()), league.b(), league.c());
        assertThat(got(league.c())).filteredOn(h -> h.contains("your title")).singleElement().satisfies(h -> assertThat(h)
                .contains(name(league.a())).contains(name(league.b())).endsWith("are one win from your title"));
        assertThat(got(league.a())).noneMatch(h -> h.contains("your title"));

        // The last one crowns the champion: that has its own pushes, not a result.
        pushes.clear();
        play(league, lastRound(league, t, league.a(), league.b()), league.a(), league.b());
        assertThat(got(league.c())).contains(name(league.a()) + " took " + t.get("title").asString() + " from you")
                .noneMatch(h -> h.contains(" beat "));
    }
}
