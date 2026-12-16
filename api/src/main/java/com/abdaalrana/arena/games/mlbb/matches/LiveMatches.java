package com.abdaalrana.arena.games.mlbb.matches;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.abdaalrana.arena.games.mlbb.MlbbDtos.LiveMatchDto;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.StartMatchRequest;

/** Matches being played right now (PLAN.md 8.1): from Start until they're saved or left. */
@Repository
public class LiveMatches {

    /** After this a match that was never saved or left is no longer "now" (the phone died, say). */
    static final Duration MAX_AGE = Duration.ofHours(1);

    private final JdbcClient jdbc;
    private final Clock clock;

    public LiveMatches(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public List<LiveMatchDto> of(Long leagueId) {
        return jdbc.sql("""
                select * from mlbb_live_matches
                where league_id = :league and started_at > :since order by started_at""")
                .param("league", leagueId)
                .param("since", Timestamp.from(clock.instant().minus(MAX_AGE)))
                .query((rs, n) -> new LiveMatchDto(rs.getString("role"), rs.getLong("player1_id"),
                        rs.getLong("character1_id"), rs.getLong("player2_id"), rs.getLong("character2_id"),
                        rs.getObject("series_id", Long.class), rs.getLong("started_by_user_id"),
                        rs.getTimestamp("started_at").toInstant()))
                .list();
    }

    /**
     * Puts a match up. It replaces whatever this person had up, and any match either player was in. The
     * same match again (a hero changed, or the other phone took over) keeps its start time.
     */
    LiveMatchDto start(Long leagueId, StartMatchRequest req, String role, Long userId) {
        Instant since = of(leagueId).stream()
                .filter(m -> m.role().equals(role) && samePair(m, req.player1Id(), req.player2Id()))
                .map(LiveMatchDto::startedAt)
                .findFirst()
                .orElseGet(clock::instant);
        jdbc.sql("""
                delete from mlbb_live_matches where league_id = :league
                and (started_by_user_id = :user or player1_id in (:p1, :p2) or player2_id in (:p1, :p2))""")
                .param("league", leagueId)
                .param("user", userId)
                .param("p1", req.player1Id())
                .param("p2", req.player2Id())
                .update();
        jdbc.sql("""
                insert into mlbb_live_matches (league_id, started_by_user_id, role, player1_id, character1_id,
                  player2_id, character2_id, series_id, started_at)
                values (:league, :user, :role, :p1, :c1, :p2, :c2, :series, :at)""")
                .param("league", leagueId)
                .param("user", userId)
                .param("role", role)
                .param("p1", req.player1Id())
                .param("c1", req.character1Id())
                .param("p2", req.player2Id())
                .param("c2", req.character2Id())
                .param("series", req.seriesId())
                .param("at", Timestamp.from(since))
                .update();
        return new LiveMatchDto(role, req.player1Id(), req.character1Id(), req.player2Id(), req.character2Id(),
                req.seriesId(), userId, since);
    }

    /** The match this person started, if it's still up. */
    boolean stop(Long leagueId, Long userId) {
        return jdbc.sql("delete from mlbb_live_matches where league_id = :league and started_by_user_id = :user")
                .param("league", leagueId)
                .param("user", userId)
                .update() > 0;
    }

    /** These two finished their match (it was saved, from whichever phone). */
    void finished(Long leagueId, Long player1Id, Long player2Id) {
        jdbc.sql("""
                delete from mlbb_live_matches where league_id = :league
                and player1_id in (:p1, :p2) and player2_id in (:p1, :p2)""")
                .param("league", leagueId)
                .param("p1", player1Id)
                .param("p2", player2Id)
                .update();
    }

    private static boolean samePair(LiveMatchDto m, Long a, Long b) {
        return (m.player1Id().equals(a) && m.player2Id().equals(b)) || (m.player1Id().equals(b) && m.player2Id().equals(a));
    }
}
