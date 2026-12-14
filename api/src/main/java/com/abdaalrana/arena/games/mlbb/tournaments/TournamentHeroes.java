package com.abdaalrana.arena.games.mlbb.tournaments;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.random.RandomGenerator;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.heroes.CharacterEntity;
import com.abdaalrana.arena.games.mlbb.heroes.CharacterRepository;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroDtos.FaceOffHeroesDto;
import com.abdaalrana.arena.tournaments.Tournament;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentChanged;
import com.abdaalrana.arena.tournaments.TournamentRepository;
import com.abdaalrana.arena.tournaments.TournamentSeries;
import com.abdaalrana.arena.tournaments.TournamentSeriesRepository;

/**
 * Heroes in an MLBB tournament (PLAN.md milestone 15, slice 2b): the admin's bans, the one hero Arena
 * deals each player for a match (revealed in Face-off), and the check on saved matches.
 */
@Service
public class TournamentHeroes {

    /** One hero each (user decision 2026-12-14: Arena deals it, Face-off reveals it, nobody picks). */
    static final int HAND_SIZE = 1;

    private final MlbbModule module;
    private final TournamentRepository tournaments;
    private final TournamentSeriesRepository series;
    private final CharacterRepository characters;
    private final EventLog events;
    private final JdbcClient jdbc;
    private final RandomGenerator random;
    private final Clock clock;

    public TournamentHeroes(MlbbModule module, TournamentRepository tournaments, TournamentSeriesRepository series,
            CharacterRepository characters, EventLog events, JdbcClient jdbc, RandomGenerator random, Clock clock) {
        this.module = module;
        this.tournaments = tournaments;
        this.series = series;
        this.characters = characters;
        this.events = events;
        this.jdbc = jdbc;
        this.random = random;
        this.clock = clock;
    }

    // ------------------------------------------------------------------ bans

    @Transactional(readOnly = true)
    public List<Long> bans(Long leagueId, Long tournamentId) {
        module.requireLeague(leagueId);
        tournament(leagueId, tournamentId);
        return banned(tournamentId);
    }

    /** Replaces the bans; only while the tournament hasn't started. */
    @Transactional
    public List<Long> setBans(Long leagueId, Long tournamentId, List<Long> heroIds, AuthUser admin) {
        module.requireLeague(leagueId);
        Tournament t = tournaments.lock(tournamentId, leagueId).orElseThrow(() -> ApiException.notFound("Tournament"));
        if (!Tournament.ANNOUNCED.equals(t.getStatus())) {
            throw ApiException.conflict("TOURNAMENT_STARTED", "Bans can only change before the tournament starts.");
        }
        Set<Long> ids = new LinkedHashSet<>(heroIds == null ? List.of() : heroIds);
        for (Long id : ids) {
            characters.findById(id).filter(c -> MlbbModule.GAME_ID.equals(c.getGameId()))
                    .orElseThrow(() -> ApiException.notFound("Hero"));
        }
        jdbc.sql("delete from mlbb_tournament_bans where tournament_id = :t").param("t", tournamentId).update();
        for (Long id : ids) {
            jdbc.sql("insert into mlbb_tournament_bans (tournament_id, character_id) values (:t, :c)")
                    .param("t", tournamentId).param("c", id).update();
        }
        events.record(leagueId, admin.id(), "tournament.updated", new TournamentChanged(tournamentId, t.getStatus()));
        return banned(tournamentId);
    }

    // ------------------------------------------------------------------ hands

    /**
     * Face-off for a series: deals each player their hero if it hasn't been (user decision 2026-12-14:
     * no hands, no picking; Arena deals one hero each and Face-off is the reveal) and returns both.
     */
    @Transactional
    public FaceOffHeroesDto faceOff(Long leagueId, Long seriesId) {
        TournamentSeries s = playableSeries(leagueId, seriesId);
        return new FaceOffHeroesDto(seriesId, s.getPlayer1Id(), dealt(s, s.getPlayer1Id()), s.getPlayer2Id(), dealt(s, s.getPlayer2Id()));
    }

    /** Before a tournament match is saved or its heroes fixed: each side plays the hero Arena dealt them. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void requireHeroes(Long seriesId, Long player1Id, Long hero1, Long player2Id, Long hero2) {
        TournamentSeries s = series.findById(seriesId).orElseThrow(() -> ApiException.notFound("Tournament match"));
        if (!dealt(s, player1Id).equals(hero1) || !dealt(s, player2Id).equals(hero2)) {
            throw ApiException.badRequest("NOT_THE_DEALT_HERO", "Each player plays the hero Arena dealt them. Open Face-off from the tournament.");
        }
    }

    // ------------------------------------------------------------------ helpers

    private Tournament tournament(Long leagueId, Long tournamentId) {
        return tournaments.findByIdAndLeagueId(tournamentId, leagueId).orElseThrow(() -> ApiException.notFound("Tournament"));
    }

    private TournamentSeries playableSeries(Long leagueId, Long seriesId) {
        module.requireLeague(leagueId);
        TournamentSeries s = series.findById(seriesId).orElseThrow(() -> ApiException.notFound("Tournament match"));
        Tournament t = tournament(leagueId, s.getTournamentId());
        if (!Tournament.LIVE.equals(t.getStatus()) && !Tournament.FINISHED.equals(t.getStatus())) {
            throw ApiException.conflict("TOURNAMENT_NOT_LIVE", "This tournament isn't being played right now.");
        }
        if (s.getPlayer1Id() == null || s.getPlayer2Id() == null) {
            throw ApiException.conflict("SERIES_NOT_READY", "Who plays this one isn't decided yet.");
        }
        return s;
    }

    private List<Long> banned(Long tournamentId) {
        return jdbc.sql("select character_id from mlbb_tournament_bans where tournament_id = :t order by character_id")
                .param("t", tournamentId).query(Long.class).list();
    }

    /** The hero dealt to this player for the series, dealt now if it hasn't been (the series row is locked so it's dealt once). */
    private Long dealt(TournamentSeries s, Long userId) {
        Long hero = picked(s.getId(), userId);
        if (hero != null) return hero;
        jdbc.sql("select id from tournament_series where id = :s for update").param("s", s.getId()).query(Long.class).single();
        hero = picked(s.getId(), userId);
        if (hero != null) return hero;
        List<Long> dealt = deal(s, userId);
        if (dealt.isEmpty()) throw ApiException.conflict("NO_HEROES", "There are no heroes left to deal.");
        hero = dealt.get(0);
        jdbc.sql("insert into mlbb_hand_picks (series_id, user_id, character_id, locked_at) values (:s, :u, :c, :at)")
                .param("s", s.getId()).param("u", userId).param("c", hero).param("at", Timestamp.from(clock.instant())).update();
        return hero;
    }

    private Long picked(Long seriesId, Long userId) {
        return jdbc.sql("select character_id from mlbb_hand_picks where series_id = :s and user_id = :u")
                .param("s", seriesId).param("u", userId).query(Long.class).optional().orElse(null);
    }

    /** A hero of the series' role this player hasn't played in the tournament, never a banned one. */
    private List<Long> deal(TournamentSeries s, Long userId) {
        Set<Long> banned = new HashSet<>(banned(s.getTournamentId()));
        Set<Long> used = new HashSet<>(jdbc.sql("""
                select case when m.player1_id = :u then m.character1_id else m.character2_id end
                from tournament_series_matches sm
                join tournament_series ts on ts.id = sm.series_id
                join matches m on m.id = sm.match_id
                where ts.tournament_id = :t and ts.id <> :s and m.deleted_at is null
                  and (m.player1_id = :u or m.player2_id = :u)
                union
                select hp.character_id from mlbb_hand_picks hp join tournament_series ts on ts.id = hp.series_id
                where ts.tournament_id = :t and ts.id <> :s and hp.user_id = :u""")
                .param("u", userId).param("t", s.getTournamentId()).param("s", s.getId())
                .query(Long.class).list());
        String role = s.getRole();
        List<CharacterEntity> all = characters.findByGameIdOrderByNameAsc(MlbbModule.GAME_ID).stream()
                .filter(CharacterEntity::isActive).filter(c -> !banned.contains(c.getId())).toList();
        List<Long> inRole = all.stream().filter(c -> role == null || role.equalsIgnoreCase(c.getPrimaryRole())
                || role.equalsIgnoreCase(c.getSecondaryRole())).map(CharacterEntity::getId).toList();
        List<Long> out = new ArrayList<>();
        take(out, inRole.stream().filter(id -> !used.contains(id)).toList());
        take(out, inRole);
        take(out, all.stream().map(CharacterEntity::getId).toList());
        return out;
    }

    /** Adds random heroes from candidates (not already in) until the hand is full. */
    private void take(List<Long> hand, List<Long> candidates) {
        List<Long> left = new ArrayList<>(candidates.stream().filter(id -> !hand.contains(id)).toList());
        for (int i = left.size() - 1; i > 0; i--) Collections.swap(left, i, random.nextInt(i + 1));
        for (Long id : left) {
            if (hand.size() >= HAND_SIZE) return;
            hand.add(id);
        }
    }
}
