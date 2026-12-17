package com.abdaalrana.arena.tournaments;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.random.RandomGenerator;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.tournaments.Bracket.Result;
import com.abdaalrana.arena.tournaments.Bracket.Standing;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentChanged;

/**
 * Runs a tournament's format (PLAN.md 3.9): creates its series when it starts, and after every
 * result works out the ladder, a decider if one is needed, and the champion. Wins come from the
 * linked matches each time, so fixing or deleting a match is always reflected.
 */
@Service
public class TournamentEngine {

    /** A series with what its matches say: wins include head starts, scores (MLBB: kills) don't; winner is null while it's on. */
    public record SeriesView(TournamentSeries series, int wins1, int wins2, int score1, int score2, Long winnerId, List<Long> matchIds) {

        public boolean decided() {
            return winnerId != null;
        }
    }

    private final TournamentSeriesRepository seriesRepo;
    private final JdbcClient jdbc;
    private final RandomGenerator random;
    private final EventLog events;
    private final Clock clock;
    private final TournamentPushes pushes;

    public TournamentEngine(TournamentSeriesRepository seriesRepo, JdbcClient jdbc, RandomGenerator random,
            EventLog events, Clock clock, TournamentPushes pushes) {
        this.pushes = pushes;
        this.seriesRepo = seriesRepo;
        this.jdbc = jdbc;
        this.random = random;
        this.events = events;
        this.clock = clock;
    }

    // ------------------------------------------------------------------ start

    /** Creates the series for the tournament's format; entrants in the order they joined. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void generate(Tournament t, List<Long> entrants) {
        int n = entrants.size();
        List<String> roles = new ArrayList<>();
        int round = 0;
        if (Bracket.ROUND_ROBIN.equals(t.getFormat())) {
            int passes = Bracket.roundRobinPasses(n);
            roles = drawRoles(t.getLeagueId(), passes, Set.of());
            for (int p = 0; p < passes; p++) {
                round++;
                addPass(t, TournamentSeries.ROUND_ROBIN, round, roles.get(p), entrants);
            }
            return;
        }
        // The Climb: a qualifier (none with two players), then the ladder.
        int passes = Bracket.qualifierPasses(n);
        int rungs = Bracket.ladderSize(n) - 1;
        roles = drawRoles(t.getLeagueId(), passes + rungs, Set.of());
        for (int p = 0; p < passes; p++) {
            round++;
            addPass(t, TournamentSeries.QUALIFIER, round, roles.get(p), entrants);
        }
        for (int r = 0; r < rungs; r++) {
            round++;
            TournamentSeries rung = new TournamentSeries(t.getId(), TournamentSeries.CLIMB, round, 1, roles.get(passes + r),
                    null, null, 2);
            if (passes == 0) { // two players: straight to a best-of-3 final
                rung.setPlayer1Id(entrants.get(0));
                rung.setPlayer2Id(entrants.get(1));
            } else if (r == rungs - 1) {
                rung.setHeadStart2(1); // seed 1 waits at the top and starts the final 1-0 up
            }
            seriesRepo.save(rung);
        }
    }

    private void addPass(Tournament t, String stage, int round, String role, List<Long> entrants) {
        int slot = 0;
        for (long[] pair : Bracket.pairs(entrants)) {
            seriesRepo.save(new TournamentSeries(t.getId(), stage, round, ++slot, role, pair[0], pair[1], 1));
        }
    }

    /** count roles from the league's active ones, shuffled, no repeats until all have had a turn. */
    private List<String> drawRoles(Long leagueId, int count, Set<String> avoid) {
        List<String> active = jdbc.sql("select name from roles where league_id = :league and active order by sort_order, id")
                .param("league", leagueId).query(String.class).list();
        List<String> out = new ArrayList<>();
        if (active.isEmpty()) {
            for (int i = 0; i < count; i++) out.add(null);
            return out;
        }
        List<String> bag = new ArrayList<>();
        while (out.size() < count) {
            if (bag.isEmpty()) {
                bag.addAll(active);
                if (out.isEmpty() && !avoid.isEmpty() && bag.size() > avoid.size()) bag.removeAll(avoid);
                shuffle(bag);
            }
            out.add(bag.remove(bag.size() - 1));
        }
        return out;
    }

    private void shuffle(List<String> list) {
        for (int i = list.size() - 1; i > 0; i--) Collections.swap(list, i, random.nextInt(i + 1));
    }

    // ------------------------------------------------------------------ progress

    /** Every series of the tournament with its current wins and winner, in round and slot order. */
    @Transactional(readOnly = true)
    public List<SeriesView> view(Long tournamentId) {
        return viewAll(List.of(tournamentId)).getOrDefault(tournamentId, List.of());
    }

    /** view() for many tournaments in two queries: tournament id -> its series (absent if it has none). */
    @Transactional(readOnly = true)
    public Map<Long, List<SeriesView>> viewAll(Collection<Long> tournamentIds) {
        Map<Long, List<SeriesView>> out = new HashMap<>();
        if (tournamentIds.isEmpty()) return out;
        List<TournamentSeries> all = seriesRepo.findByTournamentIdInOrderByTournamentIdAscRoundAscSlotAsc(tournamentIds);
        if (all.isEmpty()) return out;
        Map<Long, List<long[]>> played = playedBySeries(tournamentIds);
        for (TournamentSeries s : all) {
            out.computeIfAbsent(s.getTournamentId(), k -> new ArrayList<>()).add(score(s, played.getOrDefault(s.getId(), List.of())));
        }
        return out;
    }

    /**
     * Brings the bracket up to date after a result changed: ladder players, the decider, and, when the
     * deciding series is won, the champion (who takes the title). actorId is who caused it. Returns
     * who was told that their next match is on.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Set<Long> progress(Tournament t, List<Long> entrants, Long actorId) {
        Set<Long> told = new HashSet<>();
        if (!Tournament.LIVE.equals(t.getStatus())) return told;
        List<TournamentSeries> all = seriesRepo.findByTournamentIdOrderByRoundAscSlotAsc(t.getId());
        Set<Long> readyBefore = new HashSet<>();
        for (TournamentSeries s : all) if (s.getPlayer1Id() != null && s.getPlayer2Id() != null) readyBefore.add(s.getId());
        Map<Long, List<long[]>> played = playedBySeries(t.getId());
        Long champion = Bracket.ROUND_ROBIN.equals(t.getFormat())
                ? progressRoundRobin(t, all, played, entrants)
                : progressClimb(all, played, entrants);
        if (champion != null) {
            award(t, champion, actorId);
            return told;
        }
        // A later match just got both its players (a rung, the final, a decider): they're up.
        List<TournamentSeries> now = seriesRepo.findByTournamentIdOrderByRoundAscSlotAsc(t.getId());
        for (TournamentSeries s : now) {
            if (s.getPlayer1Id() == null || s.getPlayer2Id() == null || readyBefore.contains(s.getId())) continue;
            if (!played.getOrDefault(s.getId(), List.of()).isEmpty()) continue;
            pushes.ready(t, s, stageName(s, now));
            told.add(s.getPlayer1Id());
            told.add(s.getPlayer2Id());
        }
        return told;
    }

    /** What a later match is called: "Rung 1", "the final", "the decider". all: the tournament's series in order. */
    static String stageName(TournamentSeries s, List<TournamentSeries> all) {
        if (TournamentSeries.DECIDER.equals(s.getStage())) return "the decider";
        List<Long> rungs = all.stream().filter(x -> TournamentSeries.CLIMB.equals(x.getStage())).map(TournamentSeries::getId).toList();
        int i = rungs.indexOf(s.getId());
        return i == rungs.size() - 1 ? "the final" : "Rung " + (i + 1);
    }

    private Long progressRoundRobin(Tournament t, List<TournamentSeries> all, Map<Long, List<long[]>> played, List<Long> entrants) {
        List<SeriesView> games = new ArrayList<>();
        TournamentSeries decider = null;
        int lastRound = 0;
        Set<String> usedRoles = new HashSet<>();
        for (TournamentSeries s : all) {
            lastRound = Math.max(lastRound, s.getRound());
            if (s.getRole() != null) usedRoles.add(s.getRole());
            if (TournamentSeries.DECIDER.equals(s.getStage())) decider = s;
            else games.add(score(s, played.getOrDefault(s.getId(), List.of())));
        }
        boolean allDone = games.stream().allMatch(SeriesView::decided);
        List<Standing> table = allDone ? Bracket.standings(entrants, results(games)) : List.of();
        boolean tied = allDone && Bracket.topTwoTied(table);
        if (!tied) {
            if (decider != null && played.getOrDefault(decider.getId(), List.of()).isEmpty()) seriesRepo.delete(decider);
            return allDone ? table.get(0).player() : null;
        }
        long a = table.get(0).player();
        long b = table.get(1).player();
        if (decider == null) {
            String role = drawRoles(t.getLeagueId(), 1, usedRoles).get(0);
            decider = seriesRepo.save(new TournamentSeries(t.getId(), TournamentSeries.DECIDER, lastRound + 1, 1, role, a, b, 1));
        } else if (played.getOrDefault(decider.getId(), List.of()).isEmpty()) {
            decider.setPlayer1Id(a);
            decider.setPlayer2Id(b);
        }
        return score(decider, played.getOrDefault(decider.getId(), List.of())).winnerId();
    }

    private Long progressClimb(List<TournamentSeries> all, Map<Long, List<long[]>> played, List<Long> entrants) {
        List<SeriesView> qualifier = new ArrayList<>();
        List<TournamentSeries> rungs = new ArrayList<>();
        for (TournamentSeries s : all) {
            if (TournamentSeries.QUALIFIER.equals(s.getStage())) qualifier.add(score(s, played.getOrDefault(s.getId(), List.of())));
            else if (TournamentSeries.CLIMB.equals(s.getStage())) rungs.add(s);
        }
        if (rungs.isEmpty()) return null;
        // The seeds are set once the ladder is played on: a kill fixed later never swaps who's in it.
        boolean climbing = rungs.stream().anyMatch(r -> !played.getOrDefault(r.getId(), List.of()).isEmpty());
        if (climbing) {
            for (int j = 1; j < rungs.size(); j++) {
                TournamentSeries before = rungs.get(j - 1);
                rungs.get(j).setPlayer1Id(score(before, played.getOrDefault(before.getId(), List.of())).winnerId());
            }
        } else if (!qualifier.isEmpty()) {
            boolean seeded = qualifier.stream().allMatch(SeriesView::decided);
            List<Standing> seeds = seeded ? Bracket.standings(entrants, results(qualifier)) : List.of();
            int k = rungs.size() + 1;
            Long climber = seeded ? seeds.get(k - 1).player() : null;
            for (int j = 0; j < rungs.size(); j++) {
                TournamentSeries rung = rungs.get(j);
                rung.setPlayer1Id(climber);
                rung.setPlayer2Id(seeded ? seeds.get(k - 2 - j).player() : null);
                SeriesView v = score(rung, played.getOrDefault(rung.getId(), List.of()));
                climber = v.winnerId();
            }
        }
        TournamentSeries last = rungs.get(rungs.size() - 1);
        return score(last, played.getOrDefault(last.getId(), List.of())).winnerId();
    }

    private static List<Result> results(List<SeriesView> decided) {
        List<Result> out = new ArrayList<>();
        for (SeriesView v : decided) {
            if (v.decided()) out.add(new Result(v.series().getPlayer1Id(), v.series().getPlayer2Id(), v.winnerId(), v.score1(), v.score2(),
                    v.matchIds().isEmpty() ? 0 : v.matchIds().get(v.matchIds().size() - 1)));
        }
        return out;
    }

    /** Wins from the series' matches (only those between its two players) plus head starts. */
    private static SeriesView score(TournamentSeries s, List<long[]> matches) {
        Long p1 = s.getPlayer1Id();
        Long p2 = s.getPlayer2Id();
        List<Long> ids = new ArrayList<>();
        int w1 = s.getHeadStart1();
        int w2 = s.getHeadStart2();
        int s1 = 0;
        int s2 = 0;
        for (long[] m : matches) {
            ids.add(m[0]);
            if (p1 == null || p2 == null) continue;
            s1 += (int) (m[2] == p1 ? m[3] : m[4]);
            s2 += (int) (m[2] == p1 ? m[4] : m[3]);
            if (m[1] == p1) w1++;
            else if (m[1] == p2) w2++;
        }
        Long winner = null;
        if (p1 != null && p2 != null) {
            if (w1 >= s.getWinsNeeded()) winner = p1;
            else if (w2 >= s.getWinsNeeded()) winner = p2;
        }
        return new SeriesView(s, w1, w2, s1, s2, winner, ids);
    }

    /** Series id -> [match id, winner id, player 1 id, score 1, score 2] of its live matches, oldest first. */
    private Map<Long, List<long[]>> playedBySeries(Long tournamentId) {
        return playedBySeries(List.of(tournamentId));
    }

    private Map<Long, List<long[]>> playedBySeries(Collection<Long> tournamentIds) {
        Map<Long, List<long[]>> out = new HashMap<>();
        jdbc.sql("""
                select sm.series_id, m.id, m.winner_id, m.player1_id, m.score1, m.score2 from tournament_series_matches sm
                join tournament_series s on s.id = sm.series_id
                join matches m on m.id = sm.match_id
                where s.tournament_id in (:t) and m.deleted_at is null
                order by m.created_at, m.id""")
                .param("t", tournamentIds)
                .query(rs -> {
                    out.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>()).add(new long[] {rs.getLong(2), rs.getLong(3), rs.getLong(4),
                            rs.getLong(5), rs.getLong(6)});
                });
        return out;
    }

    // ------------------------------------------------------------------ the title

    /** Finishes the tournament: the champion takes the title from its holder, or defends it. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void award(Tournament t, Long championId, Long actorId) {
        Instant now = clock.instant();
        Timestamp at = Timestamp.from(now);
        t.setStatus(Tournament.FINISHED);
        t.setChampionUserId(championId);
        t.setEndedAt(now);
        Long holder = jdbc.sql("select user_id from title_holds where league_id = :league and title_id = :title and until is null")
                .param("league", t.getLeagueId()).param("title", t.getTitleId()).query(Long.class).optional().orElse(null);
        if (Objects.equals(championId, holder)) {
            jdbc.sql("update title_holds set defences = defences + 1 where league_id = :league and title_id = :title and until is null")
                    .param("league", t.getLeagueId()).param("title", t.getTitleId()).update();
        } else {
            jdbc.sql("update title_holds set until = :now where league_id = :league and title_id = :title and until is null")
                    .param("now", at).param("league", t.getLeagueId()).param("title", t.getTitleId()).update();
            jdbc.sql("""
                    insert into title_holds (league_id, title_id, user_id, tournament_id, since)
                    values (:league, :title, :user, :tournament, :now)""")
                    .param("league", t.getLeagueId()).param("title", t.getTitleId()).param("user", championId)
                    .param("tournament", t.getId()).param("now", at).update();
        }
        events.record(t.getLeagueId(), actorId, "tournament.finished", new TournamentChanged(t.getId(), t.getStatus()));
        pushes.champion(t, championId, holder);
    }
}
