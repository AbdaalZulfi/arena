package com.abdaalrana.arena.tournaments;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.tournaments.Bracket.Result;
import com.abdaalrana.arena.tournaments.Bracket.Standing;
import com.abdaalrana.arena.tournaments.TournamentEngine.SeriesView;

/**
 * What a saved tournament match means to the others (PLAN.md 3.10, user decision 2026-12-16): the
 * result for whoever wasn't playing, and a warning to the title's holder when someone else is one
 * win from taking it. Only while the tournament goes on; its end has its own pushes.
 */
@Component
public class TournamentNews {

    private final TournamentEngine engine;
    private final TournamentPushes pushes;
    private final JdbcClient jdbc;
    private final Clock clock;

    public TournamentNews(TournamentEngine engine, TournamentPushes pushes, JdbcClient jdbc, Clock clock) {
        this.engine = engine;
        this.pushes = pushes;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** After a match was saved for a series. told: who has just been told they're up (they know enough). */
    void afterMatch(Tournament t, Long seriesId, List<Long> entrants, Set<Long> told) {
        if (!Tournament.LIVE.equals(t.getStatus())) return;
        List<SeriesView> all = engine.view(t.getId());
        SeriesView played = all.stream().filter(v -> v.series().getId().equals(seriesId)).findFirst().orElseThrow();
        if (played.decided()) result(t, all, played, told);
        danger(t, all, entrants, told);
    }

    private void result(Tournament t, List<SeriesView> all, SeriesView played, Set<Long> told) {
        Long p1 = played.series().getPlayer1Id();
        Long p2 = played.series().getPlayer2Id();
        Long loser = played.winnerId().equals(p1) ? p2 : p1;
        Set<Long> not = new HashSet<>(told);
        not.add(p1);
        not.add(p2);
        List<TournamentSeries> series = all.stream().map(SeriesView::series).toList();
        String stage;
        if (TournamentSeries.HILL.equals(played.series().getStage())) {
            // Player 1 is the king: they stay, with one more win of the three, or the hill is the challenger's.
            stage = played.winnerId().equals(p1) ? "Still king, " + winsAsKing(all, p1) + " of " + Bracket.HILL_WINS + " wins." : "Takes the hill.";
        } else if (played.series().isDependent()) {
            stage = capital(TournamentEngine.stageName(played.series(), series)) + ", "
                    + Math.max(played.wins1(), played.wins2()) + "–" + Math.min(played.wins1(), played.wins2()) + ".";
        } else {
            List<SeriesView> table = all.stream().filter(v -> v.series().getStage().equals(played.series().getStage())).toList();
            String stageName = played.series().getStage();
            // Lucky Lives makes its rounds one at a time, so only this round's games can be counted.
            if (TournamentSeries.LIVES.equals(stageName)) table = table.stream().filter(v -> v.series().getRound() == played.series().getRound()).toList();
            stage = (TournamentSeries.LIVES.equals(stageName) ? capital(TournamentEngine.stageName(played.series(), series)) + ": "
                    : Bracket.KING_OF_THE_HILL.equals(t.getFormat()) ? "First round: "
                    : TournamentSeries.QUALIFIER.equals(stageName) ? "Qualifier: " : TournamentSeries.GROUP.equals(stageName) ? "Group stage: " : "")
                    + table.stream().filter(SeriesView::decided).count() + " of " + table.size() + " played.";
        }
        // Who plays next, once the result has settled it (a rung, the final, a decider).
        SeriesView next = all.stream().filter(v -> v.series().isDependent() && !v.decided() && known(v)).findFirst().orElse(null);
        pushes.result(t, not, played.winnerId(), loser, stage,
                next == null ? null : next.series(), next == null ? null : TournamentEngine.stageName(next.series(), series));
    }

    private void danger(Tournament t, List<SeriesView> all, List<Long> entrants, Set<Long> told) {
        Long holder = jdbc.sql("""
                select h.user_id from title_holds h join league_members m on m.league_id = h.league_id and m.user_id = h.user_id
                where h.league_id = :l and h.title_id = :title and h.until is null and m.active""")
                .param("l", t.getLeagueId()).param("title", t.getTitleId()).query(Long.class).optional().orElse(null);
        if (holder == null || told.contains(holder)) return;
        List<Long> close = new ArrayList<>();
        for (Long player : oneWinAway(t, all, entrants)) {
            if (!player.equals(holder) && firstTime(t, holder, player)) close.add(player);
        }
        if (!close.isEmpty()) pushes.danger(t, holder, close);
    }

    /** Who would be champion by winning their next match. */
    static List<Long> oneWinAway(Tournament t, List<SeriesView> all, List<Long> entrants) {
        if (Bracket.KING_OF_THE_HILL.equals(t.getFormat())) {
            // Only the king can win it, and only with one win to go. Player 1 of the game that is on is the king.
            return all.stream().filter(v -> TournamentSeries.HILL.equals(v.series().getStage()) && !v.decided())
                    .map(v -> v.series().getPlayer1Id()).filter(king -> winsAsKing(all, king) == Bracket.HILL_WINS - 1).toList();
        }
        SeriesView last = null; // the match that decides the title: the final, or a round robin's decider
        for (SeriesView v : all) if (v.series().isDependent()) last = v;
        List<Long> out = new ArrayList<>();
        if (last != null) {
            if (last.decided() || !known(last)) return out;
            if (last.series().getWinsNeeded() - last.wins1() == 1) out.add(last.series().getPlayer1Id());
            if (last.series().getWinsNeeded() - last.wins2() == 1) out.add(last.series().getPlayer2Id());
            return out;
        }
        if (!Bracket.ROUND_ROBIN.equals(t.getFormat())) return out;
        List<SeriesView> open = all.stream().filter(v -> !v.decided()).toList();
        if (open.size() != 1) return out;
        TournamentSeries s = open.get(0).series();
        for (Long player : List.of(s.getPlayer1Id(), s.getPlayer2Id())) {
            List<Result> results = new ArrayList<>();
            for (SeriesView v : all) {
                if (v.decided()) results.add(new Result(v.series().getPlayer1Id(), v.series().getPlayer2Id(), v.winnerId()));
            }
            results.add(new Result(s.getPlayer1Id(), s.getPlayer2Id(), player));
            List<Standing> table = Bracket.standings(entrants, results);
            if (!Bracket.topTwoTied(table) && Objects.equals(table.get(0).player(), player)) out.add(player);
        }
        return out;
    }

    /** King of the Hill: the games this player has won as king. */
    private static long winsAsKing(List<SeriesView> all, Long player) {
        return all.stream().filter(v -> TournamentSeries.HILL.equals(v.series().getStage()) && player.equals(v.winnerId())
                && player.equals(v.series().getPlayer1Id())).count();
    }

    /** Once per challenger in a tournament, however often the score changes after that. */
    private boolean firstTime(Tournament t, Long holder, Long challenger) {
        return jdbc.sql("""
                insert into reminders (league_id, user_id, kind, subject, sent_at) values (:l, :u, 'danger', :s, :at)
                on conflict (league_id, user_id, kind, subject) do nothing""")
                .param("l", t.getLeagueId()).param("u", holder).param("s", t.getId() + ":" + challenger)
                .param("at", Timestamp.from(clock.instant())).update() == 1;
    }

    private static boolean known(SeriesView v) {
        return v.series().getPlayer1Id() != null && v.series().getPlayer2Id() != null;
    }

    private static String capital(String s) {
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }
}
