package com.abdaalrana.arena.games.mlbb.cards;

import java.util.List;

import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.games.mlbb.cards.powers.AllInPower;
import com.abdaalrana.arena.tournaments.TournamentSeries;
import com.abdaalrana.arena.tournaments.TournamentSeriesRepository;

/**
 * All In's second win, for whoever wins the round it was played for. As Last Stand's: when that round is
 * saved it's tied to the card (card_effects.match_id), and while the round stands its winner has one win
 * more (the match's head start). card_effects.amount remembers who has it: 0 nobody, 1 player one, 2 player
 * two; it moves if the winner changes and is taken back if the round is removed. After Redo and Last Stand.
 */
@Component
@Order(3)
public class AllInRule implements MatchRule {

    private final JdbcClient jdbc;
    private final TournamentSeriesRepository series;

    public AllInRule(JdbcClient jdbc, TournamentSeriesRepository series) {
        this.jdbc = jdbc;
        this.series = series;
    }

    private record Stake(Long effectId, Long matchId, int given) {
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void settle(Long leagueId, Long seriesId, Long saving, Long actorId) {
        List<Stake> stakes = jdbc.sql("""
                select e.id, e.match_id, coalesce(e.amount, 0) from card_plays p
                join cards c on c.id = p.card_id
                join card_effects e on e.play_id = p.id and e.kind = 'counts_twice'
                where p.series_id = :s and c.key = :k and p.state = 'applied' order by p.id""")
                .param("s", seriesId).param("k", AllInPower.KEY)
                .query((rs, n) -> new Stake(rs.getLong(1), (Long) rs.getObject(2), rs.getInt(3))).list();
        for (Stake stake : stakes) {
            Long match = stake.matchId();
            if (match == null) {
                // The round it was played for: the one being saved now.
                if (saving == null) continue;
                match = saving;
                jdbc.sql("update card_effects set match_id = :m where id = :e").param("m", match).param("e", stake.effectId()).update();
            }
            Long winner = jdbc.sql("select winner_id from matches where id = :m and deleted_at is null").param("m", match)
                    .query(Long.class).optional().orElse(null);
            TournamentSeries s = series.findById(seriesId).orElseThrow();
            int now = winner == null ? 0 : winner.equals(s.getPlayer1Id()) ? 1 : winner.equals(s.getPlayer2Id()) ? 2 : 0;
            if (now == stake.given()) continue;
            if (stake.given() == 1) s.setHeadStart1(Math.max(0, s.getHeadStart1() - 1));
            if (stake.given() == 2) s.setHeadStart2(Math.max(0, s.getHeadStart2() - 1));
            if (now == 1) s.setHeadStart1(s.getHeadStart1() + 1);
            if (now == 2) s.setHeadStart2(s.getHeadStart2() + 1);
            series.saveAndFlush(s);
            jdbc.sql("update card_effects set amount = :a where id = :e").param("a", now).param("e", stake.effectId()).update();
        }
    }
}
