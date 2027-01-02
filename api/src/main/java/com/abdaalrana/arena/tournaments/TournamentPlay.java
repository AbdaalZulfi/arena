package com.abdaalrana.arena.tournaments;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentChanged;
import com.abdaalrana.arena.tournaments.TournamentEngine.SeriesView;

/**
 * How a game module's matches play a tournament's series (PLAN.md 3.9). Game modules call this
 * inside their own match transactions; the core never calls the modules.
 */
@Service
public class TournamentPlay {

    private final TournamentRepository tournaments;
    private final TournamentSeriesRepository seriesRepo;
    private final TournamentEngine engine;
    private final TournamentService service;
    private final EventLog events;
    private final JdbcClient jdbc;
    private final TournamentNews news;
    private final TournamentPushes pushes;

    public TournamentPlay(TournamentRepository tournaments, TournamentSeriesRepository seriesRepo, TournamentEngine engine,
            TournamentService service, EventLog events, JdbcClient jdbc, TournamentNews news, TournamentPushes pushes) {
        this.news = news;
        this.pushes = pushes;
        this.tournaments = tournaments;
        this.seriesRepo = seriesRepo;
        this.engine = engine;
        this.service = service;
        this.events = events;
        this.jdbc = jdbc;
    }

    /** Refuses a new match for the series unless it's on, between its two players, in its role. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void requirePlayable(Long leagueId, Long seriesId, Long player1Id, Long player2Id, String role) {
        TournamentSeries s = seriesRepo.findById(seriesId).orElseThrow(() -> ApiException.notFound("Tournament match"));
        Tournament t = tournaments.lock(s.getTournamentId(), leagueId).orElseThrow(() -> ApiException.notFound("Tournament match"));
        if (!Tournament.LIVE.equals(t.getStatus())) {
            throw ApiException.conflict("TOURNAMENT_NOT_LIVE", "This tournament isn't being played right now.");
        }
        SeriesView v = engine.view(t.getId()).stream().filter(x -> x.series().getId().equals(seriesId)).findFirst().orElseThrow();
        if (s.getPlayer1Id() == null || s.getPlayer2Id() == null) {
            throw ApiException.conflict("SERIES_NOT_READY", "Who plays this one isn't decided yet.");
        }
        boolean samePlayers = (s.getPlayer1Id().equals(player1Id) && s.getPlayer2Id().equals(player2Id))
                || (s.getPlayer1Id().equals(player2Id) && s.getPlayer2Id().equals(player1Id));
        if (!samePlayers) throw ApiException.badRequest("WRONG_PLAYERS", "This tournament match is between other players.");
        if (v.decided()) throw ApiException.conflict("SERIES_DECIDED", "This one is already decided.");
        // Every game is its own round (user decision 2026-12-17): the game being played has its own role.
        String gameRole = v.currentRole();
        if (gameRole != null && !gameRole.equalsIgnoreCase(role)) {
            throw ApiException.badRequest("WRONG_ROLE", "This game is a " + gameRole + " round.");
        }
    }

    /** Links a saved match to its series and moves the tournament on (it may crown the champion). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void link(Long seriesId, Long matchId, Long actorId) {
        TournamentSeries s = seriesRepo.findById(seriesId).orElseThrow();
        jdbc.sql("insert into tournament_series_matches (series_id, match_id) values (:s, :m)")
                .param("s", seriesId).param("m", matchId).update();
        Set<Long> told = refresh(s.getTournamentId(), actorId);
        Tournament t = tournaments.findById(s.getTournamentId()).orElseThrow();
        // The series goes on: the next game's role is drawn now, and both players hear it's on.
        if (Tournament.LIVE.equals(t.getStatus())) {
            SeriesView next = engine.prepareNextGame(t, seriesId);
            if (!next.decided()) {
                pushes.nextGame(t, s, next.game(), next.currentRole(), next.wins1(), next.wins2());
                told.add(s.getPlayer1Id());
                told.add(s.getPlayer2Id());
            }
        }
        news.afterMatch(t, seriesId, service.entrantsOf(t.getId()), told);
    }

    /** The series a match was played in, or null. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Long seriesOfMatch(Long matchId) {
        return jdbc.sql("select series_id from tournament_series_matches where match_id = :m")
                .param("m", matchId).query(Long.class).optional().orElse(null);
    }

    /** The tournament a series belongs to; null for a game with no series. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Long tournamentOfSeries(Long seriesId) {
        if (seriesId == null) return null;
        return jdbc.sql("select tournament_id from tournament_series where id = :s")
                .param("s", seriesId).query(Long.class).optional().orElse(null);
    }

    /** A season's tournament games: match id to the tournament it was played for. */
    @Transactional(readOnly = true)
    public Map<Long, Long> tournamentsOfSeason(Long seasonId) {
        Map<Long, Long> of = new HashMap<>();
        jdbc.sql("""
                select sm.match_id, s.tournament_id from tournament_series_matches sm
                join tournament_series s on s.id = sm.series_id
                join matches m on m.id = sm.match_id
                where m.season_id = :season""")
                .param("season", seasonId).query(rs -> { of.put(rs.getLong(1), rs.getLong(2)); });
        return of;
    }

    /** The tournament a match was played for, or null. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Long tournamentOfMatch(Long matchId) {
        return jdbc.sql("""
                select s.tournament_id from tournament_series_matches sm join tournament_series s on s.id = sm.series_id
                where sm.match_id = :m""")
                .param("m", matchId).query(Long.class).optional().orElse(null);
    }

    /**
     * Before a match changes: a tournament match keeps its players and role, and its result can only
     * change (or it be deleted) while the tournament is live and nothing that depends on it has been played.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void requireChangeAllowed(Long matchId, boolean resultChanges, boolean playersOrRoleChange) {
        Long seriesId = jdbc.sql("select series_id from tournament_series_matches where match_id = :m")
                .param("m", matchId).query(Long.class).optional().orElse(null);
        if (seriesId == null) return;
        if (playersOrRoleChange) {
            throw ApiException.conflict("TOURNAMENT_MATCH", "A tournament match keeps its players and role. Delete it and play it again.");
        }
        if (!resultChanges) return;
        TournamentSeries s = seriesRepo.findById(seriesId).orElseThrow();
        Tournament t = tournaments.findById(s.getTournamentId()).orElseThrow();
        if (!Tournament.LIVE.equals(t.getStatus())) {
            throw ApiException.conflict("TOURNAMENT_OVER", "This match was played in a tournament that's over, so its result stays.");
        }
        List<SeriesView> all = engine.view(t.getId());
        // A later game of the same series was played in its own round, with its own heroes: fix that one first.
        SeriesView own = all.stream().filter(v -> v.series().getId().equals(seriesId)).findFirst().orElseThrow();
        if (!own.matchIds().isEmpty() && !own.matchIds().get(own.matchIds().size() - 1).equals(matchId)) {
            throw new ApiException(HttpStatus.CONFLICT, "LATER_GAMES_PLAYED", "A later game of this match has been played. Fix that one first.");
        }
        boolean laterPlayed = all.stream().anyMatch(v -> !v.matchIds().isEmpty() && dependsOn(v.series(), s));
        if (laterPlayed) {
            throw new ApiException(HttpStatus.CONFLICT, "LATER_TOURNAMENT_MATCHES",
                    "Matches that depend on this one have been played. Fix those first.");
        }
    }

    /** Whether later depends on earlier: the ladder and the decider depend on the table; a rung on the rungs below. */
    private static boolean dependsOn(TournamentSeries later, TournamentSeries earlier) {
        // The Joust's last round follows from the rounds before it: who is in front, and the wins there are to take.
        if (TournamentSeries.JOUST.equals(later.getStage())) return TournamentSeries.ROUND_ROBIN.equals(earlier.getStage());
        if (later.getId().equals(earlier.getId()) || !later.isDependent()) return false;
        if (!earlier.isDependent()) return true;
        return later.getRound() > earlier.getRound();
    }

    /** After a tournament match changed: bring its bracket up to date. Returns who was told they're up. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Set<Long> refresh(Long tournamentId, Long actorId) {
        Tournament t = tournaments.findById(tournamentId).orElseThrow();
        Tournament locked = tournaments.lock(t.getId(), t.getLeagueId()).orElseThrow();
        Set<Long> told = engine.progress(locked, service.entrantsOf(locked.getId()), actorId);
        if (Tournament.LIVE.equals(locked.getStatus())) {
            events.record(locked.getLeagueId(), actorId, "tournament.updated", new TournamentChanged(locked.getId(), locked.getStatus()));
        }
        return told;
    }
}
