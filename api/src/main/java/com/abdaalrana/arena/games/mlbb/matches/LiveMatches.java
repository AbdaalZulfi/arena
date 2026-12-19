package com.abdaalrana.arena.games.mlbb.matches;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.abdaalrana.arena.games.mlbb.MlbbDtos.LiveMatchDto;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.StartMatchRequest;

/**
 * Matches being played right now (PLAN.md 8.1): from Start until they're saved or left. The match and its
 * running score are the server's (owner 2026-12-19): every phone on it reads and changes this one row, so
 * they all show the same. A row is one match between two players; a player is in one at a time.
 */
@Repository
public class LiveMatches {

    /** After this a match that was never saved or left is no longer "now" (the phone died, say). */
    static final Duration MAX_AGE = Duration.ofHours(1);

    private static final String COLUMNS = """
            id, role, player1_id, character1_id, player2_id, character2_id, series_id, started_by_user_id, started_at,
            kills1, kills2, winner_user_id, version""";

    private final JdbcClient jdbc;
    private final Clock clock;

    public LiveMatches(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    private static LiveMatchDto row(ResultSet rs, int n) throws SQLException {
        return new LiveMatchDto(rs.getLong("id"), rs.getString("role"), rs.getLong("player1_id"), rs.getLong("character1_id"),
                rs.getLong("player2_id"), rs.getLong("character2_id"), rs.getObject("series_id", Long.class),
                rs.getLong("started_by_user_id"), rs.getTimestamp("started_at").toInstant(), rs.getInt("kills1"), rs.getInt("kills2"),
                rs.getObject("winner_user_id", Long.class), rs.getInt("version"));
    }

    private Timestamp since() {
        return Timestamp.from(clock.instant().minus(MAX_AGE));
    }

    public List<LiveMatchDto> of(Long leagueId) {
        return jdbc.sql("select " + COLUMNS + " from mlbb_live_matches where league_id = :league and started_at > :since order by started_at")
                .param("league", leagueId).param("since", since()).query(LiveMatches::row).list();
    }

    /** One match that is still up, by its id. */
    Optional<LiveMatchDto> find(Long leagueId, Long id) {
        return jdbc.sql("select " + COLUMNS + " from mlbb_live_matches where league_id = :league and id = :id and started_at > :since")
                .param("league", leagueId).param("id", id).param("since", since()).query(LiveMatches::row).optional();
    }

    /**
     * What a start did: the match as it stands, whether it was already up (the caller joined it), and the
     * matches it took down (what the caller or either player was in before).
     */
    record Started(LiveMatchDto match, boolean joined, List<LiveMatchDto> down) {
    }

    /**
     * Start on a match. If these two are already up in this match (the same tournament match, or the same
     * role outside one), the caller joins it: its score and start time stay, and its heroes follow the
     * caller's (a hero changed after Start). Otherwise it's a new match: the caller leaves whatever else
     * they had open, any match either player was in comes down, and it starts on the score the caller brings (a phone that kept
     * count with no signal), or 0-0.
     */
    Started start(Long leagueId, StartMatchRequest req, String role, int most, Long userId) {
        LiveMatchDto up = of(leagueId).stream().filter(m -> sameMatch(m, req, role)).findFirst().orElse(null);
        if (up != null) {
            boolean swapped = !up.player1Id().equals(req.player1Id());
            Long hero1 = swapped ? req.character2Id() : req.character1Id();
            Long hero2 = swapped ? req.character1Id() : req.character2Id();
            boolean changed = !hero1.equals(up.character1Id()) || !hero2.equals(up.character2Id());
            jdbc.sql("""
                    update mlbb_live_matches set character1_id = :c1, character2_id = :c2,
                      joined = case when :user = any(joined) then joined else array_append(joined, :user) end,
                      version = version + :bump
                    where id = :id""")
                    .param("c1", hero1).param("c2", hero2).param("user", userId).param("bump", changed ? 1 : 0).param("id", up.id()).update();
            return new Started(find(leagueId, up.id()).orElseThrow(), true, List.of());
        }
        // The caller is off whatever else they had open; and a player is in one match at a time.
        List<LiveMatchDto> down = new ArrayList<>(leave(leagueId, userId));
        down.addAll(jdbc.sql("delete from mlbb_live_matches where league_id = :league"
                + " and (player1_id in (:p1, :p2) or player2_id in (:p1, :p2)) returning " + COLUMNS)
                .param("league", leagueId).param("p1", req.player1Id()).param("p2", req.player2Id()).query(LiveMatches::row).list());
        Long id = jdbc.sql("""
                insert into mlbb_live_matches (league_id, started_by_user_id, role, player1_id, character1_id,
                  player2_id, character2_id, series_id, started_at, joined, kills1, kills2, winner_user_id)
                values (:league, :user, :role, :p1, :c1, :p2, :c2, :series, :at, array[:user]::bigint[], :k1, :k2, :winner)
                returning id""")
                .param("league", leagueId).param("user", userId).param("role", role)
                .param("p1", req.player1Id()).param("c1", req.character1Id())
                .param("p2", req.player2Id()).param("c2", req.character2Id())
                .param("series", req.seriesId(), java.sql.Types.BIGINT).param("at", Timestamp.from(clock.instant()))
                .param("k1", within(req.kills1(), most)).param("k2", within(req.kills2(), most))
                .param("winner", req.winnerId(), java.sql.Types.BIGINT)
                .query(Long.class).single();
        return new Started(find(leagueId, id).orElseThrow(), false, down);
    }

    /**
     * One kill more or less for a player of the match, never under zero or over the game's most. As a
     * step, not a number to set, so two phones counting at the same moment both count.
     */
    Optional<LiveMatchDto> kill(Long leagueId, Long id, Long playerId, int delta, int most, Long userId) {
        int changed = jdbc.sql("""
                update mlbb_live_matches set
                  kills1 = case when player1_id = :p then greatest(0, least(:most, kills1 + :d)) else kills1 end,
                  kills2 = case when player2_id = :p then greatest(0, least(:most, kills2 + :d)) else kills2 end,
                  joined = case when :user = any(joined) then joined else array_append(joined, :user) end,
                  version = version + 1
                where league_id = :league and id = :id and started_at > :since and :p in (player1_id, player2_id)""")
                .param("p", playerId).param("most", most).param("d", delta).param("user", userId)
                .param("league", leagueId).param("id", id).param("since", since()).update();
        return changed == 0 ? Optional.empty() : find(leagueId, id);
    }

    /** Marks the winner (one of its two players), or takes the mark off (null). */
    Optional<LiveMatchDto> mark(Long leagueId, Long id, Long winnerId, Long userId) {
        int changed = jdbc.sql("""
                update mlbb_live_matches set winner_user_id = :w,
                  joined = case when :user = any(joined) then joined else array_append(joined, :user) end,
                  version = version + 1
                where league_id = :league and id = :id and started_at > :since
                  and (cast(:w as bigint) is null or :w in (player1_id, player2_id))""")
                .param("w", winnerId, java.sql.Types.BIGINT).param("user", userId).param("league", leagueId).param("id", id).param("since", since()).update();
        return changed == 0 ? Optional.empty() : find(leagueId, id);
    }

    /**
     * This person left the match they were scoring without saving. The match comes down when the last
     * person on it has left; while someone else still has it open, it stays up with its score. Returns the
     * matches that came down.
     */
    List<LiveMatchDto> leave(Long leagueId, Long userId) {
        jdbc.sql("update mlbb_live_matches set joined = array_remove(joined, :user) where league_id = :league and :user = any(joined)")
                .param("user", userId).param("league", leagueId).update();
        return jdbc.sql("delete from mlbb_live_matches where league_id = :league and joined = '{}' returning " + COLUMNS)
                .param("league", leagueId).query(LiveMatches::row).list();
    }

    /** These two finished their match (it was saved, from whichever phone). Returns what came down. */
    List<LiveMatchDto> finished(Long leagueId, Long player1Id, Long player2Id) {
        return jdbc.sql("delete from mlbb_live_matches where league_id = :league"
                + " and player1_id in (:p1, :p2) and player2_id in (:p1, :p2) returning " + COLUMNS)
                .param("league", leagueId)
                .param("p1", player1Id)
                .param("p2", player2Id)
                .query(LiveMatches::row).list();
    }

    /**
     * This person has the match open to score it. It stays up while anyone who is scoring it still has it
     * open, so one of them backing out doesn't take it from the others.
     */
    Optional<LiveMatchDto> join(Long leagueId, Long id, Long userId) {
        jdbc.sql("""
                update mlbb_live_matches set joined = array_append(joined, :user)
                where league_id = :league and id = :id and not (:user = any(joined))""")
                .param("user", userId).param("league", leagueId).param("id", id).update();
        return find(leagueId, id);
    }

    private static int within(Integer kills, int most) {
        return kills == null ? 0 : Math.max(0, Math.min(most, kills));
    }

    /** The same match: these two players (either way round), in the same tournament match, or the same role outside one. */
    private static boolean sameMatch(LiveMatchDto m, StartMatchRequest req, String role) {
        boolean samePair = (m.player1Id().equals(req.player1Id()) && m.player2Id().equals(req.player2Id()))
                || (m.player1Id().equals(req.player2Id()) && m.player2Id().equals(req.player1Id()));
        return samePair && Objects.equals(m.seriesId(), req.seriesId()) && m.role().equals(role);
    }
}
