package com.abdaalrana.arena.tournaments;

import com.abdaalrana.arena.cards.CardPacks;
import com.abdaalrana.arena.cards.CardService;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.random.RandomGenerator;

import org.jobrunr.scheduling.JobScheduler;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.GameModules;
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
    /**
     * A series with what its matches say: wins include head starts, scores (MLBB: kills) don't; winner is
     * null while it's on. roles: each game's role so far, game 1 first (user decision 2026-12-17: every
     * game is its own round, its role drawn once the game before it is saved). chargedBy: The Joust, who called
     * their Charge on it, or null; seenBy: who can't any more, having looked at their heroes or called it.
     */
    public record SeriesView(TournamentSeries series, int wins1, int wins2, int score1, int score2, Long winnerId, List<Long> matchIds,
            List<String> roles, Long chargedBy, List<Long> seenBy) {

        public boolean decided() {
            return winnerId != null;
        }

        /** The game being played now (or next): 1 + the games played. */
        public int game() {
            return matchIds.size() + 1;
        }

        /** The role of the game being played now; null when it isn't drawn (yet) or the league has no roles. */
        public String currentRole() {
            return game() <= roles.size() ? roles.get(game() - 1) : null;
        }
    }

    private final TournamentSeriesRepository seriesRepo;
    private final JdbcClient jdbc;
    private final RandomGenerator random;
    private final EventLog events;
    private final Clock clock;
    private final TournamentPushes pushes;
    private final CardService cards;
    private final CardPacks packs;
    private final JobScheduler jobs;
    private final GameModules modules;

    public TournamentEngine(TournamentSeriesRepository seriesRepo, JdbcClient jdbc, RandomGenerator random,
            EventLog events, Clock clock, TournamentPushes pushes, JobScheduler jobs, CardService cards, CardPacks packs,
            GameModules modules) {
        this.modules = modules;
        this.packs = packs;
        this.pushes = pushes;
        this.cards = cards;
        this.jobs = jobs;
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
        // A role belongs to a match, not to a round (owner 2026-12-27): each series of a pass draws its own.
        int each = Bracket.pairs(entrants).size();
        if (Bracket.ROUND_ROBIN.equals(t.getFormat())) {
            // The Joust: every round but the last, whose games are made once these are all played.
            List<List<long[]>> first = Bracket.joustFirst(entrants);
            List<String> roles = drawRoles(t.getLeagueId(), first.stream().mapToInt(List::size).sum(), Set.of());
            int done = 0;
            for (int r = 0; r < first.size(); r++) {
                for (int i = 0; i < first.get(r).size(); i++) {
                    long[] pair = first.get(r).get(i);
                    seriesRepo.save(new TournamentSeries(t.getId(), TournamentSeries.ROUND_ROBIN, r + 1, i + 1, roles.get(done++), pair[0], pair[1], 1));
                }
            }
            return;
        }
        if (Bracket.DOUBLE_ELIM.equals(t.getFormat())) {
            generateDoubleElimination(t, entrants);
            return;
        }
        if (Bracket.LUCKY_LIVES.equals(t.getFormat())) {
            // Nobody has lives yet: each player's dice are thrown when they tap them (rollLives; owner 2027-01-01: "I want
            // a value on the spot"). Only a player without a login, who can't, has them thrown now.
            jdbc.sql("update tournament_entries set lives = null where tournament_id = :t").param("t", t.getId()).update();
            jdbc.sql("select e.user_id from tournament_entries e join users u on u.id = e.user_id where e.tournament_id = :t and u.username is null")
                    .param("t", t.getId()).query(Long.class).list().forEach(player -> rollLives(t, player));
            // Round 1, everyone against everyone. Later rounds are made as each one ends.
            addRoundGames(t, TournamentSeries.LIVES, 1, 0, Bracket.roundPairs(entrants, 1), Set.of());
            return;
        }
        if (Bracket.KING_OF_THE_HILL.equals(t.getFormat())) {
            // Everyone plays everyone once for who is king first. The hill's games are made one by one, as each ends.
            addPass(t, TournamentSeries.QUALIFIER, 1, drawRoles(t.getLeagueId(), each, Set.of()), entrants);
            return;
        }
        if (Bracket.BOUNTY.equals(t.getFormat())) {
            // Round 1, everyone against everyone. Later rounds are made as each one ends.
            addRoundGames(t, TournamentSeries.BOUNTY, 1, 0, Bracket.roundPairs(entrants, 1), Set.of());
            return;
        }
        if (Bracket.CHALLENGE.equals(t.getFormat())) {
            // One match, best of 5 (owner 2026-12-18).
            String role = drawRoles(t.getLeagueId(), 1, Set.of()).get(0);
            seriesRepo.save(new TournamentSeries(t.getId(), TournamentSeries.CLIMB, 1, 1, role, entrants.get(0), entrants.get(1),
                    Bracket.FINAL_WINS));
            return;
        }
        // The Climb: everyone on the ground, and round 1, everyone against everyone. Later rounds are made as each one ends.
        jdbc.sql("update tournament_entries set step = 0 where tournament_id = :t").param("t", t.getId()).update();
        addRoundGames(t, TournamentSeries.LADDER, 1, 0, Bracket.roundPairs(entrants, 1), Set.of());
    }

    /**
     * Double elimination (user decision 2026-12-17, the M5 World Championship's knockout scaled down):
     * everyone plays everyone once (best of 1) for the seeds; then the top three or four play an upper
     * bracket, whoever loses there drops to the lower bracket, and the two bracket winners meet in a
     * best-of-5 grand final at 0–0. Out after losing two series. Two players: just the grand final.
     * Rounds: group 1; 3 seeds: upper semi 2, upper final 3, lower final 4, grand final 5; 4 seeds: upper
     * semis 2 (slots 1, 2), upper final 3 slot 1, lower round 1 3 slot 2, lower final 4, grand final 5.
     */
    private void generateDoubleElimination(Tournament t, List<Long> entrants) {
        int n = entrants.size();
        if (n == 2) {
            String role = drawRoles(t.getLeagueId(), 1, Set.of()).get(0);
            seriesRepo.save(new TournamentSeries(t.getId(), TournamentSeries.GRAND, 1, 1, role, entrants.get(0), entrants.get(1), Bracket.FINAL_WINS));
            return;
        }
        boolean four = Bracket.knockoutSize(n) == 4;
        int each = Bracket.pairs(entrants).size();
        List<String> roles = drawRoles(t.getLeagueId(), each + (four ? 6 : 4), Set.of());
        addPass(t, TournamentSeries.GROUP, 1, roles.subList(0, each), entrants);
        int r = each;
        String upper = TournamentSeries.UPPER;
        String lower = TournamentSeries.LOWER;
        seriesRepo.save(new TournamentSeries(t.getId(), upper, 2, 1, roles.get(r++), null, null, Bracket.BRACKET_WINS));
        if (four) seriesRepo.save(new TournamentSeries(t.getId(), upper, 2, 2, roles.get(r++), null, null, Bracket.BRACKET_WINS));
        seriesRepo.save(new TournamentSeries(t.getId(), upper, 3, 1, roles.get(r++), null, null, Bracket.BRACKET_WINS));
        if (four) seriesRepo.save(new TournamentSeries(t.getId(), lower, 3, 2, roles.get(r++), null, null, Bracket.BRACKET_WINS));
        seriesRepo.save(new TournamentSeries(t.getId(), lower, 4, 1, roles.get(r++), null, null, Bracket.BRACKET_WINS));
        seriesRepo.save(new TournamentSeries(t.getId(), TournamentSeries.GRAND, 5, 1, roles.get(r), null, null, Bracket.FINAL_WINS));
    }

    /** Games of a round of Lucky Lives, The Climb or Bounty, one for each of these pairs, each with its own role. after: the last slot taken. */
    private void addRoundGames(Tournament t, String stage, int round, int after, List<long[]> pairs, Set<String> usedRoles) {
        List<String> roles = drawRoles(t.getLeagueId(), pairs.size(), usedRoles);
        for (int i = 0; i < pairs.size(); i++) {
            seriesRepo.save(new TournamentSeries(t.getId(), stage, round, after + i + 1, roles.get(i), pairs.get(i)[0], pairs.get(i)[1], 1));
        }
    }

    /**
     * Throws a player's three dice for their lives in Lucky Lives. Only the first throw counts: false, and
     * nothing changes, when they have been thrown already.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean rollLives(Tournament t, Long player) {
        return jdbc.sql("update tournament_entries set lives = :n where tournament_id = :t and user_id = :u and lives is null")
                .param("n", Bracket.livesOf(random.nextInt(Bracket.DIE_FACES), random.nextInt(Bracket.DIE_FACES), random.nextInt(Bracket.DIE_FACES)))
                .param("t", t.getId()).param("u", player).update() > 0;
    }

    /** What the players of a Lucky Lives tournament rolled; one who hasn't rolled yet is absent. */
    public Map<Long, Integer> livesDealt(Long tournamentId) {
        Map<Long, Integer> out = new HashMap<>();
        jdbc.sql("select user_id, lives from tournament_entries where tournament_id = :t and lives is not null").param("t", tournamentId)
                .query(rs -> {
                    out.put(rs.getLong(1), rs.getInt(2));
                });
        return out;
    }

    /** Everyone's lives in a Lucky Lives tournament as its played rounds leave them (Bracket.lives). views: its series. */
    public static List<Bracket.Lives> lives(List<Long> entrants, Map<Long, Integer> dealt, List<SeriesView> views) {
        return Bracket.lives(entrants, dealt, livesGames(views));
    }

    /** The games of Lucky Lives' rounds that were played; its decider costs no lives. */
    private static List<Bracket.LivesGame> livesGames(List<SeriesView> views) {
        List<Bracket.LivesGame> games = new ArrayList<>();
        for (SeriesView v : views) {
            TournamentSeries s = v.series();
            if (TournamentSeries.LIVES.equals(s.getStage()) && v.decided()) {
                games.add(new Bracket.LivesGame(s.getRound(), s.getPlayer1Id(), s.getPlayer2Id(), v.winnerId(), v.score1(), v.score2(),
                        v.matchIds().get(v.matchIds().size() - 1)));
            }
        }
        return games;
    }

    /**
     * Lucky Lives (owner 2027-01-01). A round is everyone still in against everyone else still in. Whoever
     * runs out of lives is out at once: the games they haven't played are off and the others play on. Once a
     * round's games are all played the next one is made, until one player is left, the champion, or the last
     * round is over (Bracket.LIVES_ROUNDS; owner 2027-01-02): then the most lives left wins, and two who are
     * level play one decider. Lives are counted from the
     * recorded games every time, so a fixed score is always reflected; a deleted one can bring a player back.
     */
    private Long progressLuckyLives(Tournament t, List<TournamentSeries> all, Map<Long, List<long[]>> played, List<Long> entrants) {
        List<SeriesView> games = new ArrayList<>();
        List<SeriesView> decider = new ArrayList<>();
        for (TournamentSeries s : all) {
            SeriesView v = score(s, played.getOrDefault(s.getId(), List.of()));
            if (TournamentSeries.LIVES.equals(s.getStage())) games.add(v);
            else if (TournamentSeries.DECIDER.equals(s.getStage())) decider.add(v);
        }
        if (games.isEmpty()) return null;
        // Somebody played before they threw their dice: they are thrown now, for the game to count.
        games.stream().filter(v -> !v.matchIds().isEmpty()).flatMap(v -> java.util.stream.Stream.of(v.series().getPlayer1Id(), v.series().getPlayer2Id()))
                .distinct().forEach(player -> rollLives(t, player));
        Map<Long, Integer> dealt = livesDealt(t.getId());
        // Whoever still has to throw hasn't played, so they are in, whatever they roll.
        entrants.forEach(player -> dealt.putIfAbsent(player, Bracket.LIVES_START));
        List<Long> in = lives(entrants, dealt, games).stream().filter(Bracket.Lives::in).map(Bracket.Lives::player).toList();
        callOff(games, v -> in.size() < 2 || !in.contains(v.series().getPlayer1Id()) || !in.contains(v.series().getPlayer2Id()));
        if (in.size() < 2) callOff(decider, v -> true);
        if (in.size() == 1) return in.get(0);
        if (in.isEmpty()) {
            // Only a result fixed later can do this (they went on playing after they were out): who won the last game.
            return games.stream().max(Comparator.comparingLong(v -> v.matchIds().get(v.matchIds().size() - 1))).orElseThrow().winnerId();
        }
        int now = openRound(games);
        List<TournamentSeries> current = games.stream().map(SeriesView::series).filter(s -> s.getRound() == now).toList();
        Set<String> roles = new HashSet<>(current.stream().map(TournamentSeries::getRole).filter(Objects::nonNull).toList());
        // Everyone who is in plays everyone else who is in: somebody back in gets their games back.
        List<long[]> missing = Bracket.roundPairs(in, now).stream().filter(p -> current.stream().noneMatch(s ->
                (s.getPlayer1Id() == p[0] && s.getPlayer2Id() == p[1]) || (s.getPlayer1Id() == p[1] && s.getPlayer2Id() == p[0]))).toList();
        boolean over = missing.isEmpty() && games.stream().allMatch(SeriesView::decided);
        if (over && now >= Bracket.LIVES_ROUNDS) return onTop(t, now, Bracket.livesTop(lives(entrants, dealt, games), livesGames(games)), decider, roles);
        // A result was deleted after the last round: a decider nobody has played isn't due yet.
        callOff(decider, v -> true);
        if (!missing.isEmpty()) {
            addRoundGames(t, TournamentSeries.LIVES, now, current.stream().mapToInt(TournamentSeries::getSlot).max().orElse(0), missing, roles);
        } else if (over) {
            addRoundGames(t, TournamentSeries.LIVES, now + 1, 0, Bracket.roundPairs(in, now + 1), roles);
        }
        return null;
    }

    /**
     * The round being played. A result of an earlier round was deleted: a round nobody has played in yet waits
     * for it again, so it is taken out.
     */
    private int openRound(List<SeriesView> games) {
        while (true) {
            int last = lastRound(games);
            boolean owed = games.stream().anyMatch(v -> v.series().getRound() < last && !v.decided());
            if (!owed || games.stream().anyMatch(v -> v.series().getRound() == last && !v.matchIds().isEmpty())) return last;
            callOff(games, v -> v.series().getRound() == last);
        }
    }

    /** After the last round of Lucky Lives, The Climb or Bounty: whoever is on top, or the winner of a decider between two who are level. */
    private Long onTop(Tournament t, int last, List<Long> top, List<SeriesView> decider, Set<String> usedRoles) {
        if (top.size() == 1) {
            callOff(decider, v -> true);
            return top.get(0);
        }
        if (decider.isEmpty()) {
            seriesRepo.save(new TournamentSeries(t.getId(), TournamentSeries.DECIDER, last + 1, 1,
                    drawRoles(t.getLeagueId(), 1, usedRoles).get(0), top.get(0), top.get(1), 1));
            return null;
        }
        // A result fixed since can change who is level: a decider nobody has played is made again.
        TournamentSeries d = decider.get(0).series();
        if (decider.get(0).matchIds().isEmpty() && !Set.copyOf(top).equals(Set.of(d.getPlayer1Id(), d.getPlayer2Id()))) {
            callOff(decider, v -> true);
            return onTop(t, last, top, decider, usedRoles);
        }
        return decider.get(0).winnerId();
    }

    /** The Climb's games that were played; its decider moves nobody. */
    private static List<Bracket.LadderGame> ladderGames(List<SeriesView> views) {
        return gamesOf(TournamentSeries.LADDER, views);
    }

    /** Bounty's games that were played; its decider is for the title, not for gold. */
    static List<Bracket.LadderGame> bountyGames(List<SeriesView> views) {
        return gamesOf(TournamentSeries.BOUNTY, views);
    }

    private static List<Bracket.LadderGame> gamesOf(String stage, List<SeriesView> views) {
        return views.stream().filter(v -> stage.equals(v.series().getStage()) && v.decided())
                .map(v -> new Bracket.LadderGame(v.series().getPlayer1Id(), v.series().getPlayer2Id(), v.winnerId(),
                        v.matchIds().get(v.matchIds().size() - 1)))
                .toList();
    }

    /** The Climb as its played games leave it (Bracket.ladder). views: its series. */
    static Bracket.Ladder ladder(List<Long> entrants, List<SeriesView> views) {
        return Bracket.ladder(entrants, ladderGames(views));
    }

    /** The step a player stands on in The Climb (0 is the ground); null in every other type. */
    public Integer stepOf(Long tournamentId, Long userId) {
        return jdbc.sql("select coalesce(step, -1) from tournament_entries where tournament_id = :t and user_id = :u")
                .param("t", tournamentId).param("u", userId).query(Integer.class).optional().filter(step -> step >= 0).orElse(null);
    }

    /**
     * The Climb (owner 2027-01-02). A round is everyone against everyone, in any order, and the next one is made
     * when it is all played. Every game moves both its players at once (Bracket.ladder); whoever wins from the
     * last step is the champion there and then, and what is left of the round is off. After the last round
     * (Bracket.ladderRounds) the highest wins, and two who are level play one decider. Worked out from the
     * recorded games every time, so a result fixed or deleted moves everyone to where they belong.
     */
    private Long progressLadder(Tournament t, List<TournamentSeries> all, Map<Long, List<long[]>> played, List<Long> entrants) {
        List<SeriesView> games = new ArrayList<>();
        List<SeriesView> decider = new ArrayList<>();
        for (TournamentSeries s : all) {
            SeriesView v = score(s, played.getOrDefault(s.getId(), List.of()));
            if (TournamentSeries.LADDER.equals(s.getStage())) games.add(v);
            else if (TournamentSeries.DECIDER.equals(s.getStage())) decider.add(v);
        }
        if (games.isEmpty()) return null;
        Bracket.Ladder ladder = ladder(entrants, games);
        if (ladder.champion() != null) {
            callOff(games, v -> true);
            callOff(decider, v -> true);
            settleSteps(t, ladder, List.of());
            return ladder.champion();
        }
        int now = openRound(games);
        boolean over = games.stream().allMatch(SeriesView::decided);
        // A result was deleted after the last round: a decider nobody has played isn't due yet.
        if (!over) callOff(decider, v -> true);
        settleSteps(t, ladder, java.util.stream.Stream.concat(games.stream(), decider.stream()).filter(v -> !v.decided()).toList());
        if (!over) return null;
        Set<String> roles = new HashSet<>(games.stream().map(SeriesView::series).filter(s -> s.getRound() == now)
                .map(TournamentSeries::getRole).filter(Objects::nonNull).toList());
        if (now >= Bracket.ladderRounds(entrants.size())) {
            return onTop(t, now, Bracket.ladderTop(ladder, entrants, ladderGames(games)), decider, roles);
        }
        addRoundGames(t, TournamentSeries.LADDER, now + 1, 0, Bracket.roundPairs(entrants, now + 1), roles);
        return null;
    }

    /**
     * Bounty (owner 2027-01-02). A round is everyone against everyone, in any order, and the next one is made
     * when it is all played. After the last round (Bracket.bountyRounds) the most gold wins, and two who are
     * level play one decider. The gold is worked out from the recorded games every time (Bracket.bounties), so a
     * result fixed or deleted puts it where it belongs.
     */
    private Long progressBounty(Tournament t, List<TournamentSeries> all, Map<Long, List<long[]>> played, List<Long> entrants) {
        List<SeriesView> games = new ArrayList<>();
        List<SeriesView> decider = new ArrayList<>();
        for (TournamentSeries s : all) {
            (TournamentSeries.DECIDER.equals(s.getStage()) ? decider : games).add(score(s, played.getOrDefault(s.getId(), List.of())));
        }
        if (games.isEmpty()) return null;
        int now = openRound(games);
        if (!games.stream().allMatch(SeriesView::decided)) {
            // A result was deleted after the last round: a decider nobody has played isn't due yet.
            callOff(decider, v -> true);
            return null;
        }
        Set<String> roles = new HashSet<>(games.stream().map(SeriesView::series).filter(s -> s.getRound() == now)
                .map(TournamentSeries::getRole).filter(Objects::nonNull).toList());
        if (now >= Bracket.bountyRounds(entrants.size())) {
            return onTop(t, now, Bracket.bountyTop(entrants, bountyGames(games)), decider, roles);
        }
        addRoundGames(t, TournamentSeries.BOUNTY, now + 1, 0, Bracket.roundPairs(entrants, now + 1), roles);
        return null;
    }

    /**
     * Writes down where everyone stands. Whoever moved starts afresh in their games that are still to play, as
     * their new step deals (MLBB: fewer heroes the higher they are), and hears it if they had chosen already.
     */
    private void settleSteps(Tournament t, Bracket.Ladder ladder, List<SeriesView> open) {
        ladder.steps().forEach((player, step) -> {
            int moved = jdbc.sql("""
                    update tournament_entries set step = :step
                    where tournament_id = :t and user_id = :u and step is distinct from :step""")
                    .param("step", step).param("t", t.getId()).param("u", player).update();
            List<Long> theirs = open.stream().map(SeriesView::series)
                    .filter(s -> player.equals(s.getPlayer1Id()) || player.equals(s.getPlayer2Id())).map(TournamentSeries::getId).toList();
            if (moved == 0 || theirs.isEmpty()) return;
            String game = jdbc.sql("select game_id from leagues where id = :l").param("l", t.getLeagueId()).query(String.class).single();
            if (modules.find(game).map(m -> m.onStepChanged(theirs, player)).orElse(false)) pushes.pickAgain(t, player, step);
        });
    }

    /**
     * King of the Hill (owner 2027-01-01). Once everyone has played everyone, the best of them is king and
     * the others line up behind in the order they finished. There is always one game on: the king against the
     * first in line (Bracket.hill), with its own role, never the one just played. Three wins as king take the
     * title. Everything is worked out from the recorded games every time, so a result fixed or deleted changes
     * who is up next.
     */
    private Long progressHill(Tournament t, List<TournamentSeries> all, Map<Long, List<long[]>> played, List<Long> entrants) {
        List<SeriesView> qualifier = new ArrayList<>();
        List<SeriesView> games = new ArrayList<>();
        for (TournamentSeries s : all) {
            (TournamentSeries.HILL.equals(s.getStage()) ? games : qualifier).add(score(s, played.getOrDefault(s.getId(), List.of())));
        }
        if (!qualifier.stream().allMatch(SeriesView::decided)) {
            callOff(games, v -> true);
            return null;
        }
        List<Bracket.HillGame> done = games.stream().filter(SeriesView::decided)
                .map(v -> new Bracket.HillGame(v.series().getPlayer1Id(), v.series().getPlayer2Id(), v.winnerId())).toList();
        List<Long> table = Bracket.standings(entrants, results(qualifier)).stream().map(Standing::player).toList();
        Bracket.Hill hill = Bracket.hill(Bracket.hillOrder(table, done), done);
        if (hill.champion() != null) {
            callOff(games, v -> true);
            return hill.champion();
        }
        Long challenger = hill.line().get(0);
        TournamentSeries last = games.stream().filter(SeriesView::decided).map(SeriesView::series).reduce((a, b) -> b)
                .orElse(qualifier.get(qualifier.size() - 1).series());
        int round = last.getRound() + 1;
        // The game that is on stays if it is still these two's; any other was made for a result that has changed.
        callOff(games, v -> v.series().getRound() != round || !v.series().getPlayer1Id().equals(hill.king())
                || !v.series().getPlayer2Id().equals(challenger));
        if (games.stream().allMatch(SeriesView::decided)) {
            Set<String> before = last.getRole() == null ? Set.of() : Set.of(last.getRole());
            seriesRepo.save(new TournamentSeries(t.getId(), TournamentSeries.HILL, round, 1, drawRoles(t.getLeagueId(), 1, before).get(0),
                    hill.king(), challenger, 1));
        }
        return null;
    }

    private static int lastRound(List<SeriesView> games) {
        return games.stream().mapToInt(v -> v.series().getRound()).max().orElseThrow();
    }

    /** Takes the unplayed games that match out of the tournament, and out of games. */
    private void callOff(List<SeriesView> games, java.util.function.Predicate<SeriesView> which) {
        List<SeriesView> off = games.stream().filter(v -> v.matchIds().isEmpty() && which.test(v)).toList();
        if (off.isEmpty()) return;
        off.forEach(v -> seriesRepo.delete(v.series()));
        seriesRepo.flush();
        games.removeAll(off);
    }

    /**
     * Takes every game of a tournament nobody has played in out of it, with the hands, picks and power cards
     * that were on them (those cards count as never played), so that generate() can make them again.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void clear(Tournament t) {
        seriesRepo.deleteAll(seriesRepo.findByTournamentIdOrderByRoundAscSlotAsc(t.getId()));
        seriesRepo.flush();
    }

    /** One pass of everyone against everyone; roles: one per series, in the order of the pairs. */
    private void addPass(Tournament t, String stage, int round, List<String> roles, List<Long> entrants) {
        int slot = 0;
        for (long[] pair : Bracket.pairs(entrants)) {
            String role = roles.get(slot);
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
        Map<Long, List<String>> later = laterRoles(tournamentIds);
        Map<Long, List<long[]>> charges = charges(tournamentIds);
        for (TournamentSeries s : all) {
            out.computeIfAbsent(s.getTournamentId(), k -> new ArrayList<>())
                    .add(withCharge(withRoles(score(s, played.getOrDefault(s.getId(), List.of())), later.getOrDefault(s.getId(), List.of())), charges));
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
        Long champion = Bracket.LUCKY_LIVES.equals(t.getFormat())
                ? progressLuckyLives(t, all, played, entrants)
                : Bracket.KING_OF_THE_HILL.equals(t.getFormat())
                ? progressHill(t, all, played, entrants)
                : Bracket.CLIMB.equals(t.getFormat())
                ? progressLadder(t, all, played, entrants)
                : Bracket.BOUNTY.equals(t.getFormat())
                ? progressBounty(t, all, played, entrants)
                : Bracket.ROUND_ROBIN.equals(t.getFormat())
                ? progressRoundRobin(t, all, played, entrants)
                : Bracket.DOUBLE_ELIM.equals(t.getFormat())
                        ? progressDoubleElimination(all, played, entrants)
                        : progressChallenge(all, played);
        if (champion != null) {
            award(t, champion, actorId);
            return told;
        }
        if (Bracket.ROUND_ROBIN.equals(t.getFormat())) {
            // A charged game may just have been won, or one been deleted: its winner takes the loser's horse on (MLBB: their hero).
            String game = jdbc.sql("select game_id from leagues where id = :l").param("l", t.getLeagueId()).query(String.class).single();
            modules.find(game).ifPresent(m -> m.onChargesSettled(t.getId()));
        }
        // A later match just got both its players (the final, a decider): they're up.
        List<TournamentSeries> now = seriesRepo.findByTournamentIdOrderByRoundAscSlotAsc(t.getId());
        TournamentSeries round = null;
        List<TournamentSeries> joust = now.stream().filter(s -> TournamentSeries.JOUST.equals(s.getStage())).toList();
        boolean several = joust.stream().filter(s -> !readyBefore.contains(s.getId())).count() > 1;
        for (TournamentSeries s : now) {
            if (s.getPlayer1Id() == null || s.getPlayer2Id() == null || readyBefore.contains(s.getId())) continue;
            if (!played.getOrDefault(s.getId(), List.of()).isEmpty()) continue;
            if (TournamentSeries.LIVES.equals(s.getStage()) || TournamentSeries.LADDER.equals(s.getStage()) || TournamentSeries.BOUNTY.equals(s.getStage())
                    || (TournamentSeries.JOUST.equals(s.getStage()) && several)) {
                // A round of Lucky Lives, The Climb, Bounty or The Joust is several games at once: each player is told once, below.
                round = s;
                told.add(s.getPlayer1Id());
                told.add(s.getPlayer2Id());
                continue;
            }
            pushes.ready(t, s, stageName(s, now));
            told.add(s.getPlayer1Id());
            told.add(s.getPlayer2Id());
        }
        if (round != null && TournamentSeries.JOUST.equals(round.getStage())) pushes.charges(t, told);
        else if (round != null) pushes.round(t, round.getRound(), told);
        return told;
    }

    /** What a later match is called: "round 2", "the final", "the decider". all: the tournament's series in order. */
    static String stageName(TournamentSeries s, List<TournamentSeries> all) {
        if (TournamentSeries.DECIDER.equals(s.getStage())) return "the decider";
        if (TournamentSeries.LIVES.equals(s.getStage()) || TournamentSeries.LADDER.equals(s.getStage())
                || TournamentSeries.BOUNTY.equals(s.getStage())) return "round " + s.getRound();
        if (TournamentSeries.HILL.equals(s.getStage())) return "the hill";
        if (TournamentSeries.JOUST.equals(s.getStage())) return "the last game";
        if (TournamentSeries.GRAND.equals(s.getStage())) return "the grand final";
        if (TournamentSeries.UPPER.equals(s.getStage()) || TournamentSeries.LOWER.equals(s.getStage())) {
            List<TournamentSeries> side = all.stream().filter(x -> x.getStage().equals(s.getStage())).toList();
            int last = side.stream().mapToInt(TournamentSeries::getRound).max().orElse(s.getRound());
            String bracket = TournamentSeries.UPPER.equals(s.getStage()) ? "upper" : "lower";
            if (s.getRound() == last) return "the " + bracket + " final";
            List<TournamentSeries> early = side.stream().filter(x -> x.getRound() < last).toList();
            if (TournamentSeries.LOWER.equals(s.getStage())) return "lower round 1";
            return early.size() > 1 ? "upper semi " + (early.indexOf(s) + 1) : "the upper semi";
        }
        return "the final"; // a Challenge's one match
    }

    /** A round robin started before 2027-01-02: every game made at the start, and no Charges. */
    static boolean oldRoundRobin(List<TournamentSeries> all, List<Long> entrants) {
        return all.stream().noneMatch(s -> TournamentSeries.JOUST.equals(s.getStage()))
                && all.stream().filter(s -> TournamentSeries.ROUND_ROBIN.equals(s.getStage())).count() > Bracket.joustFirst(entrants).stream().mapToInt(List::size).sum();
    }

    /**
     * The Joust (owner 2027-01-02). Everyone plays everyone; the last round, where the Charges are, is made once
     * the rounds before it are played. Up to four players the two in front by then meet in the very last game, so
     * theirs is only made once the others are played. Then the most wins take the title, and two who are level
     * play one decider. Worked out from the recorded games every time, so a result fixed or deleted is always reflected.
     */
    private Long progressJoust(Tournament t, List<TournamentSeries> all, Map<Long, List<long[]>> played, List<Long> entrants) {
        Map<Long, List<long[]>> charges = charges(List.of(t.getId()));
        List<SeriesView> first = new ArrayList<>();
        List<SeriesView> last = new ArrayList<>();
        List<SeriesView> decider = new ArrayList<>();
        for (TournamentSeries s : all) {
            SeriesView v = withCharge(score(s, played.getOrDefault(s.getId(), List.of())), charges);
            (TournamentSeries.JOUST.equals(s.getStage()) ? last : TournamentSeries.DECIDER.equals(s.getStage()) ? decider : first).add(v);
        }
        if (first.isEmpty()) return null;
        if (!first.stream().allMatch(SeriesView::decided)) {
            callOff(last, v -> true);
            callOff(decider, v -> true);
            return null;
        }
        int round = lastRound(first) + 1;
        List<long[]> missing = Bracket.joustLast(entrants).stream().filter(p -> last.stream().noneMatch(v -> between(v, p))).toList();
        if (Bracket.joustEndsOnTop(entrants.size())) {
            List<Standing> front = Bracket.standings(entrants, results(first));
            long[] top = {front.get(0).player(), front.get(1).player()};
            boolean othersToPlay = entrants.size() > 2 && (missing.stream().anyMatch(p -> !same(p, top)) || last.stream().anyMatch(v -> !between(v, top) && !v.decided()));
            // Another result since, or another two in front: their game waits again, unless it was played.
            if (othersToPlay) callOff(last, v -> between(v, top));
            missing = Bracket.joustLast(entrants).stream().filter(p -> last.stream().noneMatch(v -> between(v, p))).filter(p -> !othersToPlay || !same(p, top)).toList();
        }
        if (!missing.isEmpty()) {
            Set<String> before = new HashSet<>((last.isEmpty() ? first.stream().filter(v -> v.series().getRound() == round - 1) : last.stream())
                    .map(v -> v.series().getRole()).filter(Objects::nonNull).toList());
            addRoundGames(t, TournamentSeries.JOUST, round, last.stream().mapToInt(v -> v.series().getSlot()).max().orElse(0), missing, before);
        }
        boolean over = missing.isEmpty() && last.size() == Bracket.joustLast(entrants).size() && last.stream().allMatch(SeriesView::decided);
        if (!over) {
            callOff(decider, v -> true);
            return null;
        }
        List<SeriesView> games = new ArrayList<>(first);
        games.addAll(last);
        List<Standing> table = Bracket.standings(entrants, results(games));
        List<Long> top = Bracket.levelOnTop(table) ? List.of(table.get(0).player(), table.get(1).player()) : List.of(table.get(0).player());
        return onTop(t, round, top, decider, new HashSet<>(last.stream().map(v -> v.series().getRole()).filter(Objects::nonNull).toList()));
    }

    private static boolean between(SeriesView v, long[] pair) {
        return same(new long[] {v.series().getPlayer1Id(), v.series().getPlayer2Id()}, pair);
    }

    private static boolean same(long[] a, long[] b) {
        return (a[0] == b[0] && a[1] == b[1]) || (a[0] == b[1] && a[1] == b[0]);
    }

    /** Calls the player's Charge on a game of The Joust. False: they have looked at their heroes already, or called it. */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean charge(Long seriesId, Long player) {
        return firstOn(seriesId, player, true);
    }

    /** The player saw their heroes for this game: if it is one of The Joust's last round, they can't charge on it any more. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void looked(TournamentSeries s, Long player) {
        if (TournamentSeries.JOUST.equals(s.getStage())) firstOn(s.getId(), player, false);
    }

    private boolean firstOn(Long seriesId, Long player, boolean charged) {
        return jdbc.sql("insert into tournament_charges (series_id, user_id, charged, at) values (:s, :u, :c, :at) on conflict (series_id, user_id) do nothing")
                .param("s", seriesId).param("u", player).param("c", charged).param("at", Timestamp.from(clock.instant())).update() > 0;
    }

    /** Series id -> [user id, 1 if they charged] of everyone who charged or looked. */
    private Map<Long, List<long[]>> charges(Collection<Long> tournamentIds) {
        Map<Long, List<long[]>> out = new HashMap<>();
        jdbc.sql("""
                select c.series_id, c.user_id, c.charged from tournament_charges c join tournament_series s on s.id = c.series_id
                where s.tournament_id in (:t) order by c.series_id, c.user_id""")
                .param("t", tournamentIds)
                .query(rs -> {
                    out.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>()).add(new long[] {rs.getLong(2), rs.getBoolean(3) ? 1 : 0});
                });
        return out;
    }

    private static SeriesView withCharge(SeriesView v, Map<Long, List<long[]>> charges) {
        List<long[]> on = charges.getOrDefault(v.series().getId(), List.of());
        if (on.isEmpty()) return v;
        Long by = on.stream().filter(c -> c[1] == 1).map(c -> c[0]).findFirst().orElse(null);
        return new SeriesView(v.series(), v.wins1(), v.wins2(), v.score1(), v.score2(), v.winnerId(), v.matchIds(), v.roles(), by,
                on.stream().map(c -> c[0]).toList());
    }

    private Long progressRoundRobin(Tournament t, List<TournamentSeries> all, Map<Long, List<long[]>> played, List<Long> entrants) {
        if (!oldRoundRobin(all, entrants)) return progressJoust(t, all, played, entrants);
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

    /** A Challenge is one match: whoever wins it. */
    private static Long progressChallenge(List<TournamentSeries> all, Map<Long, List<long[]>> played) {
        return all.stream().map(s -> score(s, played.getOrDefault(s.getId(), List.of())).winnerId()).filter(Objects::nonNull).findFirst().orElse(null);
    }

    /**
     * Fills the knockout as results come in: the group's table seeds it (and stays put once the knockout
     * is played on), every series' winner and loser move to where they go next. A
     * series already played on keeps its players. Returns the champion once the grand final is won.
     */
    private Long progressDoubleElimination(List<TournamentSeries> all, Map<Long, List<long[]>> played, List<Long> entrants) {
        List<SeriesView> group = new ArrayList<>();
        Map<String, TournamentSeries> ko = new HashMap<>();
        for (TournamentSeries s : all) {
            if (TournamentSeries.GROUP.equals(s.getStage())) group.add(score(s, played.getOrDefault(s.getId(), List.of())));
            else ko.put(s.getStage() + s.getRound() + "." + s.getSlot(), s);
        }
        TournamentSeries grand = all.stream().filter(s -> TournamentSeries.GRAND.equals(s.getStage())).findFirst().orElse(null);
        if (grand == null) return null;
        if (group.isEmpty()) return score(grand, played.getOrDefault(grand.getId(), List.of())).winnerId(); // two players
        boolean seeded = group.stream().allMatch(SeriesView::decided);
        List<Long> seeds = seeded ? Bracket.standings(entrants, results(group)).stream().map(Standing::player).toList() : List.of();
        Long[] seed = new Long[5];
        for (int i = 0; i < Math.min(4, seeds.size()); i++) seed[i + 1] = seeds.get(i);
        boolean four = ko.containsKey("upper2.2");
        java.util.function.Function<TournamentSeries, SeriesView> now = x -> score(x, played.getOrDefault(x.getId(), List.of()));
        java.util.function.Function<SeriesView, Long> loser = v -> v.decided()
                ? (v.winnerId().equals(v.series().getPlayer1Id()) ? v.series().getPlayer2Id() : v.series().getPlayer1Id()) : null;
        if (four) {
            SeriesView s1 = now.apply(seat(ko.get("upper2.1"), seed[1], seed[4], played));
            SeriesView s2 = now.apply(seat(ko.get("upper2.2"), seed[2], seed[3], played));
            SeriesView uf = now.apply(seat(ko.get("upper3.1"), s1.winnerId(), s2.winnerId(), played));
            SeriesView l1 = now.apply(seat(ko.get("lower3.2"), loser.apply(s1), loser.apply(s2), played));
            SeriesView lf = now.apply(seat(ko.get("lower4.1"), loser.apply(uf), l1.winnerId(), played));
            return now.apply(seat(grand, uf.winnerId(), lf.winnerId(), played)).winnerId();
        }
        SeriesView semi = now.apply(seat(ko.get("upper2.1"), seed[2], seed[3], played));
        SeriesView uf = now.apply(seat(ko.get("upper3.1"), seed[1], semi.winnerId(), played));
        SeriesView lf = now.apply(seat(ko.get("lower4.1"), loser.apply(semi), loser.apply(uf), played));
        return now.apply(seat(grand, uf.winnerId(), lf.winnerId(), played)).winnerId();
    }

    /** Puts who plays a knockout series in, unless it has been played on (then it keeps its players). */
    private static TournamentSeries seat(TournamentSeries s, Long a, Long b, Map<Long, List<long[]>> played) {
        if (played.getOrDefault(s.getId(), List.of()).isEmpty()) {
            s.setPlayer1Id(a);
            s.setPlayer2Id(b);
        }
        return s;
    }

    static List<Result> results(List<SeriesView> decided) {
        List<Result> out = new ArrayList<>();
        for (SeriesView v : decided) {
            if (v.decided()) out.add(new Result(v.series().getPlayer1Id(), v.series().getPlayer2Id(), v.winnerId(), v.score1(), v.score2(),
                    v.matchIds().isEmpty() ? 0 : v.matchIds().get(v.matchIds().size() - 1), v.chargedBy() != null));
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
        List<String> roles = new ArrayList<>();
        roles.add(s.getRole());
        return new SeriesView(s, w1, w2, s1, s2, winner, ids, roles, null, List.of());
    }

    /** The view with the roles of its games 2+ after game 1's. */
    private static SeriesView withRoles(SeriesView v, List<String> later) {
        List<String> roles = new ArrayList<>(v.roles());
        roles.addAll(later);
        return new SeriesView(v.series(), v.wins1(), v.wins2(), v.score1(), v.score2(), v.winnerId(), v.matchIds(), List.copyOf(roles), v.chargedBy(), v.seenBy());
    }

    /** Series id -> the roles of its games 2, 3, … in order. */
    private Map<Long, List<String>> laterRoles(Collection<Long> tournamentIds) {
        Map<Long, List<String>> out = new HashMap<>();
        jdbc.sql("""
                select g.series_id, g.role from tournament_series_games g join tournament_series s on s.id = g.series_id
                where s.tournament_id in (:t) order by g.series_id, g.game""")
                .param("t", tournamentIds)
                .query(rs -> {
                    out.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>()).add(rs.getString(2));
                });
        return out;
    }

    /**
     * After a game of a series is saved and the series goes on: draws the next game's role (user decision
     * 2026-12-17: every game is its own round, made on the fly), never one this series has had. Does
     * nothing when the series is decided or the role is already there (a match deleted and played again).
     * Returns the view after it.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public SeriesView prepareNextGame(Tournament t, Long seriesId) {
        SeriesView v = view(t.getId()).stream().filter(x -> x.series().getId().equals(seriesId)).findFirst().orElseThrow();
        if (v.decided() || v.game() <= v.roles().size()) return v;
        String role = drawRoles(t.getLeagueId(), 1, new HashSet<>(v.roles().stream().filter(Objects::nonNull).toList())).get(0);
        for (int game = v.roles().size() + 1; game <= v.game(); game++) {
            jdbc.sql("insert into tournament_series_games (series_id, game, role) values (:s, :g, :r) on conflict do nothing")
                    .param("s", seriesId).param("g", game).param("r", role).update();
        }
        return view(t.getId()).stream().filter(x -> x.series().getId().equals(seriesId)).findFirst().orElseThrow();
    }

    // ------------------------------------------------------------------ for power cards (PLAN.md 3.9)

    /** The league's active roles, in their order (Call the role offers these). */
    public List<String> activeRoles(Long leagueId) {
        return jdbc.sql("select name from roles where league_id = :league and active order by sort_order, id")
                .param("league", leagueId).query(String.class).list();
    }

    /** A role drawn again, never one in avoid while others are left (Veto). */
    public String drawRole(Long leagueId, Set<String> avoid) {
        List<String> left = new ArrayList<>(activeRoles(leagueId));
        left.removeAll(avoid);
        if (left.isEmpty()) return drawRoles(leagueId, 1, Set.of()).get(0);
        return left.get(random.nextInt(left.size()));
    }

    /** Sets a game's role: game 1's is the series', later ones are in tournament_series_games. */
    public void setRole(Long seriesId, int game, String role) {
        if (game == 1) {
            jdbc.sql("update tournament_series set role = :r where id = :s").param("r", role).param("s", seriesId).update();
            // The match as already read in this transaction has to say so too: the hands dealt next in it
            // (a role card deals both again at once) take the role from there.
            seriesRepo.findById(seriesId).ifPresent(s -> s.setRole(role));
        } else {
            jdbc.sql("""
                    insert into tournament_series_games (series_id, game, role) values (:s, :g, :r)
                    on conflict (series_id, game) do update set role = excluded.role""")
                    .param("s", seriesId).param("g", game).param("r", role).update();
        }
    }

    /** A final: the match that decides the champion (a Challenge's match, a grand final, a decider). */
    public boolean isFinal(TournamentSeries s) {
        if (TournamentSeries.GRAND.equals(s.getStage()) || "decider".equals(s.getStage())) return true;
        if (!"climb".equals(s.getStage())) return false;
        Integer top = jdbc.sql("select max(round) from tournament_series where tournament_id = :t and stage = 'climb'")
                .param("t", s.getTournamentId()).query(Integer.class).single();
        return top != null && top == s.getRound();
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

    // ------------------------------------------------------------------ the next one

    /**
     * The break between tournaments is one day, and it runs by itself (owner 2026-12-18): the next one is
     * announced NEXT_AFTER after one ends and starts JOIN_WINDOW after that, with whoever is in.
     */
    static final java.time.Duration NEXT_AFTER = java.time.Duration.ofHours(23);
    static final java.time.Duration JOIN_WINDOW = java.time.Duration.ofHours(1);

    /** An announced tournament with a start time starts by itself then (TournamentService.autoStart). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void scheduleStart(Tournament t) {
        Long leagueId = t.getLeagueId();
        Long id = t.getId();
        jobs.<TournamentService>schedule(t.getStartsAt(), s -> s.autoStart(leagueId, id));
    }

    /** How long the holder has to pick which of the challenger's titles they play for; then Arena draws one. */
    static final java.time.Duration STAKE_WINDOW = java.time.Duration.ofHours(24);

    /** A Challenge waits for its stake: when the wait runs out, Arena draws it (TournamentService.drawStake). */
    public void scheduleStake(Tournament t) {
        Long leagueId = t.getLeagueId();
        Long id = t.getId();
        jobs.<TournamentService>schedule(t.getStakeDueAt(), s -> s.drawStake(leagueId, id));
    }

    /** A tournament ended: the next one is announced NEXT_AFTER later, by a job (TournamentService.announceNext). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void scheduleNext(Tournament t) {
        if (Bracket.CHALLENGE.equals(t.getFormat())) {
            afterChallenge(t);
            return;
        }
        Long leagueId = t.getLeagueId();
        Long endedId = t.getId();
        jobs.<TournamentService>schedule(clock.instant().plus(NEXT_AFTER), s -> s.announceNext(leagueId, endedId));
    }

    /**
     * A challenge ended. It schedules no tournament of its own, but one that fell due while it was live
     * (announceNext does nothing while anything is open) is announced now.
     */
    private void afterChallenge(Tournament t) {
        announceOverdue(t.getLeagueId());
    }

    /**
     * The league's last tournament, when the one after it fell due and nothing announced it: a challenge
     * was live then, the server was down, or it ended before Arena announced the next one by itself.
     * Empty while the last one is open, or its own job is still to come.
     */
    public java.util.Optional<Long> overdue(Long leagueId) {
        record Last(Long id, String status, Instant endedAt) {
        }
        Last last = jdbc.sql("""
                select id, status, ended_at from tournaments where league_id = :l and format <> 'challenge'
                order by created_at desc, id desc limit 1""")
                .param("l", leagueId)
                .query((rs, n) -> new Last(rs.getLong(1), rs.getString(2),
                        rs.getTimestamp(3) == null ? null : rs.getTimestamp(3).toInstant()))
                .optional().orElse(null);
        if (last == null || last.endedAt() == null || Tournament.ANNOUNCED.equals(last.status()) || Tournament.LIVE.equals(last.status())) {
            return java.util.Optional.empty();
        }
        if (last.endedAt().plus(NEXT_AFTER).isAfter(clock.instant())) return java.util.Optional.empty(); // its own job is still to come
        return java.util.Optional.of(last.id());
    }

    /** An overdue tournament is announced in a minute, by the same job as any other (it does nothing while one is open). */
    public void announceOverdue(Long leagueId) {
        overdue(leagueId).ifPresent(endedId ->
                jobs.<TournamentService>schedule(clock.instant().plus(java.time.Duration.ofMinutes(1)), s -> s.announceNext(leagueId, endedId)));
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
        // The champion's pack. A Challenge has its own, further down: for the title its winner took.
        if (!Bracket.CHALLENGE.equals(t.getFormat())) packs.make(t.getLeagueId(), t.getId(), t.getTitleId(), championId, t.getCardOnLine());
        // A Challenge has the challenger's title on the line too (owner 2026-12-18): the holder who wins takes it.
        Long challenger = t.getCreatedBy();
        boolean stakeLost = Bracket.CHALLENGE.equals(t.getFormat()) && t.getStakeTitleId() != null && challenger != null
                && !championId.equals(challenger);
        if (stakeLost) {
            int ended = jdbc.sql("""
                    update title_holds set until = :now where league_id = :league and title_id = :title and until is null and user_id = :u""")
                    .param("now", at).param("league", t.getLeagueId()).param("title", t.getStakeTitleId()).param("u", challenger).update();
            // Only if it was still theirs to lose.
            if (ended > 0) {
                jdbc.sql("""
                        insert into title_holds (league_id, title_id, user_id, tournament_id, since)
                        values (:league, :title, :user, :tournament, :now)""")
                        .param("league", t.getLeagueId()).param("title", t.getStakeTitleId()).param("user", championId)
                        .param("tournament", t.getId()).param("now", at).update();
            } else {
                stakeLost = false;
            }
        }
        // A title won in a Challenge comes with its power card (owner 2026-12-18): a pack for the title the
        // winner took. The challenger takes the holder's; the holder takes the challenger's.
        if (Bracket.CHALLENGE.equals(t.getFormat())) {
            Long taken = !Objects.equals(championId, holder) ? t.getTitleId() : stakeLost ? t.getStakeTitleId() : null;
            if (taken != null) packs.makeForWinner(t.getLeagueId(), t.getId(), taken, championId);
        }
        events.record(t.getLeagueId(), actorId, "tournament.finished", new TournamentChanged(t.getId(), t.getStatus()));
        pushes.champion(t, championId, holder, null);
        if (stakeLost) pushes.stakeTaken(t, championId, challenger);
        scheduleNext(t);
    }
}
