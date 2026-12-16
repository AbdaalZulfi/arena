package com.abdaalrana.arena.reminders;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.GameModules;
import com.abdaalrana.arena.notifications.Notifier;
import com.abdaalrana.arena.reminders.ReminderTexts.Text;
import com.abdaalrana.arena.tournaments.TournamentEngine;
import com.abdaalrana.arena.tournaments.TournamentEngine.SeriesView;

/**
 * Reminders by push (PLAN.md 3.10, user decision 2026-12-16): what's waiting on you each evening, an
 * opponent still waiting on your pick, a league that has gone quiet, and the week on Sundays. Only
 * people with something to hear get one, never at night, at most two a day, and never two close together.
 */
@Service
@EnableConfigurationProperties(ReminderProperties.class)
public class ReminderService {

    private static final Logger log = LoggerFactory.getLogger(ReminderService.class);

    static final int WAKE = 10;
    static final int SLEEP = 23;
    static final int EVENING = 20;
    static final int RECAP = 18;
    /** How long after its hour a reminder may still go out (the server was down). */
    static final int LATE_HOURS = 2;
    static final int PER_DAY = 2;
    static final Duration GAP = Duration.ofHours(2);
    static final Duration PICK_AFTER = Duration.ofHours(3);
    /** A tournament that has just gone live told its players already. */
    static final Duration FRESH = Duration.ofHours(3);
    static final int QUIET_DAYS = 3;
    static final int STREAK = 3;

    private final JdbcClient jdbc;
    private final Clock clock;
    private final ReminderProperties props;
    private final Notifier notifier;
    private final EventLog events;
    private final TournamentEngine engine;
    private final GameModules modules;
    private final TransactionTemplate tx;

    public ReminderService(JdbcClient jdbc, Clock clock, ReminderProperties props, Notifier notifier, EventLog events,
            TournamentEngine engine, GameModules modules, TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.props = props;
        this.notifier = notifier;
        this.events = events;
        this.engine = engine;
        this.modules = modules;
        this.tx = tx;
    }

    private record LeagueRow(Long id, String gameId) {
    }

    private record Live(Long id, Instant startedAt, String title) {
    }

    /** A match both players are known for and nobody has won yet, from one player's side. */
    private record Mine(Long seriesId, Long opponentId, Instant iPicked, Instant theyPicked, boolean ready) {
    }

    /** Sends every reminder that is due now; returns how many. One league failing doesn't stop the others. */
    public int sendDue() {
        Instant now = clock.instant();
        ZonedDateTime local = now.atZone(props.zone());
        if (local.getHour() < WAKE || local.getHour() >= SLEEP) return 0;
        List<LeagueRow> leagues = jdbc.sql("select id, game_id from leagues order by id")
                .query((rs, n) -> new LeagueRow(rs.getLong(1), rs.getString(2))).list();
        int sent = 0;
        for (LeagueRow league : leagues) {
            try {
                Integer n = tx.execute(status -> forLeague(league, now, local));
                sent += n == null ? 0 : n;
            } catch (RuntimeException e) {
                log.warn("Reminders failed for league {}: {}", league.id(), e.getMessage());
            }
        }
        return sent;
    }

    private int forLeague(LeagueRow league, Instant now, ZonedDateTime local) {
        Map<Long, String> people = people(league.id());
        if (people.isEmpty()) return 0;
        Live live = jdbc.sql("""
                select t.id, t.started_at, x.name from tournaments t join titles x on x.id = t.title_id
                where t.league_id = :l and t.status = 'live'""")
                .param("l", league.id())
                .query((rs, n) -> new Live(rs.getLong(1), rs.getTimestamp(2).toInstant(), rs.getString(3)))
                .optional().orElse(null);
        Map<Long, List<Mine>> waiting = live == null ? Map.of() : openMatches(league, live);
        int sent = 0;
        if (live != null) sent += picks(league.id(), live, waiting, people, now, local);
        if (local.getDayOfWeek() == DayOfWeek.SUNDAY && within(local, RECAP)) sent += recap(league.id(), people, now, local);
        if (within(local, EVENING)) {
            if (live != null && !live.startedAt().isAfter(now.minus(FRESH))) sent += nightly(league.id(), live, waiting, people, now, local);
            sent += quiet(league.id(), people, now, local);
        }
        if (sent > 0) events.record(league.id(), null, "reminder.sent", Map.of("count", sent));
        return sent;
    }

    private static boolean within(ZonedDateTime local, int hour) {
        return local.getHour() >= hour && local.getHour() < hour + LATE_HOURS;
    }

    // ------------------------------------------------------------------ the reminders

    /** Your opponent picked three hours ago and you still haven't: once per match, several in one message. */
    private int picks(Long leagueId, Live live, Map<Long, List<Mine>> waiting, Map<Long, String> people, Instant now, ZonedDateTime local) {
        int sent = 0;
        for (Map.Entry<Long, List<Mine>> e : waiting.entrySet()) {
            Long user = e.getKey();
            List<Mine> late = e.getValue().stream()
                    .filter(m -> m.iPicked() == null && m.theyPicked() != null && !m.theyPicked().isAfter(now.minus(PICK_AFTER)))
                    .toList();
            if (late.isEmpty() || !maySend(user, now, local)) continue;
            List<String> who = new ArrayList<>();
            for (Mine m : late) if (claim(leagueId, user, "pick", String.valueOf(m.seriesId()), now)) who.add(nameOf(m.opponentId(), people));
            if (who.isEmpty()) continue;
            send(user, ReminderTexts.pick(who, live.title()), rounds(live));
            sent++;
        }
        return sent;
    }

    /** 8 PM: the matches you can play and the ones that need your hero. Nothing waiting on you: nothing sent. */
    private int nightly(Long leagueId, Live live, Map<Long, List<Mine>> waiting, Map<Long, String> people, Instant now, ZonedDateTime local) {
        int sent = 0;
        for (Map.Entry<Long, List<Mine>> e : waiting.entrySet()) {
            List<String> ready = new ArrayList<>();
            List<String> toPick = new ArrayList<>();
            for (Mine m : e.getValue()) {
                if (m.ready()) ready.add(nameOf(m.opponentId(), people));
                else if (m.iPicked() == null) toPick.add(nameOf(m.opponentId(), people));
            }
            Text text = ReminderTexts.nightly(ready, toPick);
            if (text == null || !maySend(e.getKey(), now, local)) continue;
            if (!claim(leagueId, e.getKey(), "nightly", local.toLocalDate().toString(), now)) continue;
            send(e.getKey(), text, rounds(live));
            sent++;
        }
        return sent;
    }

    /** Three days without a match: once per quiet spell, to whoever has nothing else tonight. */
    private int quiet(Long leagueId, Map<Long, String> people, Instant now, ZonedDateTime local) {
        record Last(Long id, Instant at) {
        }
        Last last = jdbc.sql("""
                select m.id, m.created_at from matches m
                where m.league_id = :l and m.deleted_at is null
                  and exists (select 1 from seasons s where s.league_id = m.league_id and s.is_current)
                order by m.created_at desc, m.id desc limit 1""")
                .param("l", leagueId)
                .query((rs, n) -> new Last(rs.getLong(1), rs.getTimestamp(2).toInstant())).optional().orElse(null);
        if (last == null) return 0;
        long days = Duration.between(last.at(), now).toDays();
        if (days < QUIET_DAYS) return 0;
        Text text = ReminderTexts.quiet(days, last.at().atZone(props.zone()).getDayOfWeek());
        int sent = 0;
        for (Long user : people.keySet()) {
            if (!maySend(user, now, local) || !claim(leagueId, user, "quiet", String.valueOf(last.id()), now)) continue;
            send(user, text, "/");
            sent++;
        }
        return sent;
    }

    /** Sunday, 6 PM: who won most in the last seven days, the best streak, and who never played. */
    private int recap(Long leagueId, Map<Long, String> people, Instant now, ZonedDateTime local) {
        Map<Long, String> members = members(leagueId);
        Map<Long, Integer> wins = new LinkedHashMap<>();
        Map<Long, Integer> run = new HashMap<>();
        Map<Long, Integer> best = new LinkedHashMap<>();
        int[] matches = {0};
        jdbc.sql("""
                select player1_id, player2_id, winner_id from matches
                where league_id = :l and deleted_at is null and source not in ('import', 'seed')
                  and created_at > :from and created_at <= :now order by created_at, id""")
                .param("l", leagueId).param("from", Timestamp.from(now.minus(Duration.ofDays(7)))).param("now", Timestamp.from(now))
                .query(rs -> {
                    matches[0]++;
                    long winner = rs.getLong(3);
                    for (long player : new long[] {rs.getLong(1), rs.getLong(2)}) {
                        boolean won = player == winner;
                        wins.merge(player, won ? 1 : 0, Integer::sum);
                        run.merge(player, 1, (streak, one) -> won ? streak + one : 0);
                        if (!won) run.put(player, 0);
                        best.merge(player, run.get(player), Math::max);
                    }
                });
        if (matches[0] == 0) return 0; // a week without a match is the quiet reminder's
        int top = wins.values().stream().mapToInt(Integer::intValue).max().orElse(0);
        List<String> leaders = wins.entrySet().stream().filter(e -> e.getValue() == top).map(e -> nameOf(e.getKey(), members)).toList();
        Map.Entry<Long, Integer> streak = best.entrySet().stream().max(Map.Entry.comparingByValue()).orElseThrow();
        boolean worth = streak.getValue() >= STREAK;
        List<String> absent = members.entrySet().stream().filter(e -> !wins.containsKey(e.getKey())).map(Map.Entry::getValue).toList();
        Text text = ReminderTexts.recap(leaders, top, matches[0], worth ? nameOf(streak.getKey(), members) : null, streak.getValue(), absent);
        int sent = 0;
        for (Long user : people.keySet()) {
            if (!maySend(user, now, local) || !claim(leagueId, user, "recap", local.toLocalDate().toString(), now)) continue;
            send(user, text, "/stats");
            sent++;
        }
        return sent;
    }

    // ------------------------------------------------------------------ helpers

    /** Each person's open matches in the live tournament (people with a login only), by user. */
    private Map<Long, List<Mine>> openMatches(LeagueRow league, Live live) {
        List<SeriesView> open = engine.view(live.id()).stream()
                .filter(v -> !v.decided() && v.series().getPlayer1Id() != null && v.series().getPlayer2Id() != null).toList();
        if (open.isEmpty()) return Map.of();
        // Null: this game has no step before a match, so every open match is ready.
        Map<Long, Map<Long, Instant>> done = modules.find(league.gameId())
                .flatMap(m -> m.readyForSeries(open.stream().map(v -> v.series().getId()).toList())).orElse(null);
        Map<Long, String> people = people(league.id());
        Map<Long, List<Mine>> out = new LinkedHashMap<>();
        for (SeriesView v : open) {
            Long id = v.series().getId();
            Long[] pair = {v.series().getPlayer1Id(), v.series().getPlayer2Id()};
            Map<Long, Instant> picks = done == null ? Map.of() : done.getOrDefault(id, Map.of());
            for (int i = 0; i < 2; i++) {
                if (!people.containsKey(pair[i])) continue;
                Instant mine = picks.get(pair[i]);
                Instant theirs = picks.get(pair[1 - i]);
                boolean ready = done == null || (mine != null && theirs != null);
                out.computeIfAbsent(pair[i], k -> new ArrayList<>()).add(new Mine(id, pair[1 - i], mine, theirs, ready));
            }
        }
        return out;
    }

    /** At most two a day, and never within two hours of the last one. */
    private boolean maySend(Long userId, Instant now, ZonedDateTime local) {
        Instant midnight = local.toLocalDate().atStartOfDay(props.zone()).toInstant();
        return jdbc.sql("""
                select count(distinct (kind, sent_at)) filter (where sent_at >= :midnight) < :max
                   and count(*) filter (where sent_at > :gap) = 0
                from reminders where user_id = :u and kind <> 'danger' and sent_at <= :now""")
                .param("midnight", Timestamp.from(midnight)).param("max", PER_DAY).param("gap", Timestamp.from(now.minus(GAP)))
                .param("u", userId).param("now", Timestamp.from(now))
                .query(Boolean.class).single();
    }

    /** True the first time only: the row is what makes a reminder go out once. */
    private boolean claim(Long leagueId, Long userId, String kind, String subject, Instant now) {
        return jdbc.sql("""
                insert into reminders (league_id, user_id, kind, subject, sent_at) values (:l, :u, :k, :s, :at)
                on conflict (league_id, user_id, kind, subject) do nothing""")
                .param("l", leagueId).param("u", userId).param("k", kind).param("s", subject).param("at", Timestamp.from(now))
                .update() == 1;
    }

    private void send(Long userId, Text text, String path) {
        notifier.toUsers(List.of(userId), text.heading(), text.body(), path);
    }

    private static String rounds(Live live) {
        return "/tournaments/" + live.id() + "?tab=rounds";
    }

    /** The league's active players who can get a push (they have a login), by id. */
    private Map<Long, String> people(Long leagueId) {
        return names(leagueId, "and u.username is not null");
    }

    private Map<Long, String> members(Long leagueId) {
        return names(leagueId, "");
    }

    private Map<Long, String> names(Long leagueId, String extra) {
        Map<Long, String> out = new LinkedHashMap<>();
        jdbc.sql("""
                select u.id, u.name from league_members m join users u on u.id = m.user_id
                where m.league_id = :l and m.active\s""" + extra + " order by m.sort_order, u.id")
                .param("l", leagueId).query(rs -> {
                    out.put(rs.getLong(1), rs.getString(2));
                });
        return out;
    }

    private String nameOf(Long userId, Map<Long, String> known) {
        String name = known.get(userId);
        if (name != null) return name;
        return Objects.requireNonNullElse(
                jdbc.sql("select name from users where id = :u").param("u", userId).query(String.class).optional().orElse(null), "Someone");
    }
}
