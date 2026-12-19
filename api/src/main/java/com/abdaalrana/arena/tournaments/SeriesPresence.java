package com.abdaalrana.arena.tournaments;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.tournaments.TournamentDtos.LiveSeriesDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentChanged;

/**
 * Who is at a tournament match right now (owner 2026-12-19): its two players, while they have the match
 * open. It's what marks a match as being played for everyone else, who can then watch it. Arriving and
 * leaving tell everyone's screens; a renewal doesn't.
 */
@Service
public class SeriesPresence {

    /** How long a player stays at a match without their app renewing it (it renews every 8 seconds). */
    static final Duration STAY = Duration.ofSeconds(20);

    private final JdbcClient jdbc;
    private final Clock clock;
    private final TournamentRepository tournaments;
    private final TournamentSeriesRepository series;
    private final EventLog events;

    public SeriesPresence(JdbcClient jdbc, Clock clock, TournamentRepository tournaments, TournamentSeriesRepository series, EventLog events) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.tournaments = tournaments;
        this.series = series;
        this.events = events;
    }

    /** You opened (here) or left one of your matches. Only while its tournament is being played. */
    @Transactional
    public void set(Long leagueId, Long seriesId, boolean here, Long userId) {
        TournamentSeries s = series.findById(seriesId).orElseThrow(() -> ApiException.notFound("Tournament match"));
        Tournament t = tournaments.findByIdAndLeagueId(s.getTournamentId(), leagueId).orElseThrow(() -> ApiException.notFound("Tournament"));
        if (!userId.equals(s.getPlayer1Id()) && !userId.equals(s.getPlayer2Id())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_YOUR_MATCH", "Only its two players are at a match.");
        }
        boolean was = at(seriesId).contains(userId);
        boolean now = here && Tournament.LIVE.equals(t.getStatus());
        if (now) {
            jdbc.sql("""
                    insert into tournament_series_presence (series_id, user_id, until) values (:s, :u, :until)
                    on conflict (series_id, user_id) do update set until = excluded.until""")
                    .param("s", seriesId).param("u", userId).param("until", Timestamp.from(clock.instant().plus(STAY))).update();
        } else {
            jdbc.sql("delete from tournament_series_presence where series_id = :s and user_id = :u").param("s", seriesId).param("u", userId).update();
        }
        if (was != now) events.record(leagueId, userId, "tournament.presence", new TournamentChanged(t.getId(), t.getStatus()));
    }

    /**
     * Players whose app went away without saying so (killed, no signal): taken off their match once their
     * time is up, and every screen is told, exactly as if they had left. So no screen has to keep asking
     * who is still there.
     */
    @Scheduled(fixedDelay = 5_000)
    @Transactional
    public void lapse() {
        List<long[]> gone = jdbc.sql("delete from tournament_series_presence where until <= :now returning series_id, user_id")
                .param("now", Timestamp.from(clock.instant())).query((rs, n) -> new long[] {rs.getLong(1), rs.getLong(2)}).list();
        for (long[] g : gone) {
            series.findById(g[0]).flatMap(s -> tournaments.findById(s.getTournamentId()))
                    .ifPresent(t -> events.record(t.getLeagueId(), g[1], "tournament.presence", new TournamentChanged(t.getId(), t.getStatus())));
        }
    }

    /** The players at this match now. */
    public List<Long> at(Long seriesId) {
        return jdbc.sql("select user_id from tournament_series_presence where series_id = :s and until > :now order by user_id")
                .param("s", seriesId).param("now", Timestamp.from(clock.instant())).query(Long.class).list();
    }

    /** Every match of the league's live tournaments with a player at it now. */
    public List<LiveSeriesDto> live(Long leagueId) {
        Map<Long, LiveSeriesDto> out = new LinkedHashMap<>();
        jdbc.sql("""
                select p.series_id, s.tournament_id, p.user_id
                from tournament_series_presence p
                join tournament_series s on s.id = p.series_id
                join tournaments t on t.id = s.tournament_id
                where t.league_id = :l and t.status = 'live' and p.until > :now
                order by p.series_id, p.user_id""")
                .param("l", leagueId).param("now", Timestamp.from(clock.instant()))
                .query((rs, n) -> new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3)})
                .list()
                .forEach(r -> out.computeIfAbsent(r[0], id -> new LiveSeriesDto(id, r[1], new ArrayList<>())).here().add(r[2]));
        return List.copyOf(out.values());
    }
}
