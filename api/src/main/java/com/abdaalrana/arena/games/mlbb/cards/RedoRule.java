package com.abdaalrana.arena.games.mlbb.cards;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;

import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.MatchDto;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.MatchRemoved;
import com.abdaalrana.arena.games.mlbb.matches.MatchRepository;

/**
 * Redo is a double-edged sword (owner 2026-12-18): the game you lost is wiped and played again, and how the
 * replay ends decides what becomes of the wiped one. Won: it stays gone. Lost: it's back, so both count.
 * Until the replay is saved, and again if the replay is taken back, it stays wiped.
 *
 * Asked whenever a game of a tournament match is saved, changed or removed, before the bracket is brought
 * up to date; it only ever touches a game a Redo wiped.
 */
@Component
@Order(1)
public class RedoRule implements MatchRule {

    private final JdbcClient jdbc;
    private final MatchRepository matches;
    private final EventLog events;
    private final Clock clock;

    public RedoRule(JdbcClient jdbc, MatchRepository matches, EventLog events, Clock clock) {
        this.jdbc = jdbc;
        this.matches = matches;
        this.events = events;
        this.clock = clock;
    }

    private record Redo(Long userId, Long wiped) {
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void settle(Long leagueId, Long seriesId, Long saving, Long actorId) {
        List<Redo> redos = jdbc.sql("""
                select p.user_id, e.match_id from card_plays p
                join cards c on c.id = p.card_id
                join card_effects e on e.play_id = p.id and e.kind = 'game_wiped'
                where p.series_id = :s and c.key = 'redo' and p.state = 'applied' and e.match_id is not null
                order by p.id""")
                .param("s", seriesId).query((rs, n) -> new Redo(rs.getLong(1), rs.getLong(2))).list();
        for (Redo redo : redos) {
            // The replay: the first game of the match that counts, saved after the wiped one.
            List<Long> later = new ArrayList<>(jdbc.sql("""
                    select m.id from tournament_series_matches sm join matches m on m.id = sm.match_id
                    where sm.series_id = :s and m.deleted_at is null and m.id > :w order by m.id""")
                    .param("s", seriesId).param("w", redo.wiped()).query(Long.class).list());
            if (saving != null && saving > redo.wiped() && !later.contains(saving)) later.add(saving);
            Long replay = later.stream().sorted().findFirst().orElse(null);
            boolean lost = replay != null && !redo.userId().equals(
                    jdbc.sql("select winner_id from matches where id = :m").param("m", replay).query(Long.class).single());
            boolean counts = jdbc.sql("select deleted_at is null from matches where id = :m").param("m", redo.wiped()).query(Boolean.class).single();
            if (lost && !counts) {
                jdbc.sql("update matches set deleted_at = null where id = :m").param("m", redo.wiped()).update();
                matches.findById(redo.wiped()).ifPresent(m -> events.record(leagueId, actorId, "match.created", MatchDto.of(m,
                        jdbc.sql("select tournament_id from tournament_series where id = :s").param("s", seriesId).query(Long.class).single())));
            } else if (!lost && counts) {
                jdbc.sql("update matches set deleted_at = :now where id = :m").param("now", Timestamp.from(clock.instant())).param("m", redo.wiped()).update();
                events.record(leagueId, actorId, "match.deleted", jdbc.sql("select id, match_no, season_id from matches where id = :m")
                        .param("m", redo.wiped()).query((rs, n) -> new MatchRemoved(rs.getLong(1), rs.getInt(2), rs.getLong(3))).single());
            }
        }
    }
}
