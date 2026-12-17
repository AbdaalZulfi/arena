package com.abdaalrana.arena.leagues;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.notifications.Notifier;

/**
 * Seasons that end by themselves (PLAN.md 3.6, user decision 2026-12-16): at ends_at the season closes
 * and the next one starts, named one up. Two days before, the league gets a heads-up.
 */
@Service
public class SeasonEnds {

    static final Duration HEADS_UP = Duration.ofDays(2);
    private static final Pattern NUMBERED = Pattern.compile("^(.*?)(\\d+)\\s*$");

    private final SeasonRepository seasons;
    private final LeagueRepository leagues;
    private final LeagueAdminService admin;
    private final Notifier notifier;
    private final JdbcClient jdbc;
    private final Clock clock;

    public SeasonEnds(SeasonRepository seasons, LeagueRepository leagues, LeagueAdminService admin, Notifier notifier,
            JdbcClient jdbc, Clock clock) {
        this.seasons = seasons;
        this.leagues = leagues;
        this.admin = admin;
        this.notifier = notifier;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** Leagues whose season is over, or will be within two days and nobody has been told. */
    public List<Long> due() {
        Instant now = clock.instant();
        return jdbc.sql("""
                select league_id from seasons where is_current
                and (ends_at <= :now or (ends_at <= :soon and end_notice_at is null)) order by league_id""")
                .param("now", Timestamp.from(now)).param("soon", Timestamp.from(now.plus(HEADS_UP)))
                .query(Long.class).list();
    }

    /**
     * One league's turn: closes its season, or sends the heads-up. A live tournament holds the season
     * open until it has its champion, and a season nobody played in runs on to the next end instead of
     * leaving an empty one behind. Returns true when a season closed.
     */
    @Transactional
    public boolean check(Long leagueId) {
        Season season = seasons.lockCurrent(leagueId).orElse(null);
        if (season == null || season.getEndsAt() == null) return false;
        Instant now = clock.instant();
        if (season.getEndsAt().isAfter(now)) {
            if (season.getEndNoticeAt() == null && !season.getEndsAt().isAfter(now.plus(HEADS_UP))) headsUp(season, now);
            return false;
        }
        if (tournamentLive(leagueId)) return false;
        League league = leagues.findById(leagueId).orElseThrow();
        Instant next = admin.gameSeasonEnd(league, now);
        if (!played(season.getId())) {
            season.setEndsAt(next);
            season.setEndNoticeAt(null);
            return false;
        }
        String name = nextName(season.getName(), seasons.findByLeagueIdOrderByStartedAtDescIdDesc(leagueId).stream()
                .map(Season::getName).toList());
        admin.roll(league, season, name, next);
        notifier.toLeague(leagueId, List.of(), season.getName() + " is over", "See what you won. " + name + " has started.", "/");
        return true;
    }

    private void headsUp(Season season, Instant now) {
        season.setEndNoticeAt(now);
        if (!played(season.getId())) return;
        long hours = Duration.between(now, season.getEndsAt()).toHours();
        notifier.toLeague(season.getLeagueId(), List.of(), season.getName() + (hours >= 36 ? " ends in 2 days" : " ends soon"),
                "Last matches before it counts.", "/");
    }

    private boolean tournamentLive(Long leagueId) {
        return jdbc.sql("select exists(select 1 from tournaments where league_id = :l and status = 'live')")
                .param("l", leagueId).query(Boolean.class).single();
    }

    private boolean played(Long seasonId) {
        return jdbc.sql("select exists(select 1 from matches where season_id = :s and deleted_at is null)")
                .param("s", seasonId).query(Boolean.class).single();
    }

    /** "Season 1" → "Season 2" ("Season N+1" when there is no number), skipping names already used. */
    static String nextName(String current, List<String> used) {
        Matcher m = NUMBERED.matcher(current);
        boolean numbered = m.matches();
        String stem = numbered ? m.group(1) : "Season ";
        long n = numbered ? Long.parseLong(m.group(2)) + 1 : used.size() + 1L;
        while (true) {
            String name = stem + n++;
            if (used.stream().noneMatch(name::equalsIgnoreCase)) return name;
        }
    }
}
