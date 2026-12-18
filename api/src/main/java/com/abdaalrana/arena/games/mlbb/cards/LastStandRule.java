package com.abdaalrana.arena.games.mlbb.cards;

import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.games.mlbb.cards.powers.LastStandPower;
import com.abdaalrana.arena.tournaments.TournamentSeries;
import com.abdaalrana.arena.tournaments.TournamentSeriesRepository;

/**
 * Last Stand's second win. The card is played before a game; when that game is saved it's tied to the card
 * (card_effects.match_id), and while that game stands and its player won it, they have one win more
 * (the match's head start, as Shield gives). Taken back if the game is removed or its winner changes.
 *
 * Asked whenever a game of a tournament match is saved, changed or removed, before the bracket is brought
 * up to date.
 */
@Component
public class LastStandRule {

    private final JdbcClient jdbc;
    private final TournamentSeriesRepository series;

    public LastStandRule(JdbcClient jdbc, TournamentSeriesRepository series) {
        this.jdbc = jdbc;
        this.series = series;
    }

    private record Stand(Long effectId, Long userId, Long matchId, boolean given) {
    }

    /** saving: a game of this match being saved right now; null otherwise. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void settle(Long seriesId, Long saving) {
        List<Stand> stands = jdbc.sql("""
                select e.id, p.user_id, e.match_id, coalesce(e.amount, 0) from card_plays p
                join cards c on c.id = p.card_id
                join card_effects e on e.play_id = p.id and e.kind = 'counts_twice'
                where p.series_id = :s and c.key = :k and p.state = 'applied' order by p.id""")
                .param("s", seriesId).param("k", LastStandPower.KEY)
                .query((rs, n) -> new Stand(rs.getLong(1), rs.getLong(2), (Long) rs.getObject(3), rs.getInt(4) == 1)).list();
        for (Stand stand : stands) {
            Long match = stand.matchId();
            if (match == null) {
                // The game it was played for: the one being saved now.
                if (saving == null) continue;
                match = saving;
                jdbc.sql("update card_effects set match_id = :m where id = :e").param("m", match).param("e", stand.effectId()).update();
            }
            Long winner = jdbc.sql("select winner_id from matches where id = :m and deleted_at is null").param("m", match)
                    .query(Long.class).optional().orElse(null);
            boolean won = stand.userId().equals(winner);
            if (won == stand.given()) continue;
            TournamentSeries s = series.findById(seriesId).orElseThrow();
            int by = won ? 1 : -1;
            if (stand.userId().equals(s.getPlayer1Id())) s.setHeadStart1(Math.max(0, s.getHeadStart1() + by));
            else s.setHeadStart2(Math.max(0, s.getHeadStart2() + by));
            series.saveAndFlush(s);
            jdbc.sql("update card_effects set amount = :a where id = :e").param("a", won ? 1 : 0).param("e", stand.effectId()).update();
        }
    }
}
