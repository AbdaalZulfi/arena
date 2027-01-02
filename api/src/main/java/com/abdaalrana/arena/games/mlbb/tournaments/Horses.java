package com.abdaalrana.arena.games.mlbb.tournaments;

import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * "Take the horse" in The Joust (owner 2027-01-02): whoever wins a charged game has the hero the loser played as an
 * extra one in their very next game, and then it goes, used or not. Who has one follows from the recorded games,
 * so it is never more than one; mlbb_horses only says which hero of a hand came this way.
 */
@Component
public class Horses {

    private final JdbcClient jdbc;

    public Horses(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** The hero this player rides in their next game: the last game they played was charged, and they won it. */
    Optional<Long> due(Long tournamentId, Long userId) {
        return jdbc.sql("""
                select case when last.player1_id = :u then last.character2_id else last.character1_id end
                from (select m.*, sm.series_id from tournament_series_matches sm
                      join tournament_series ts on ts.id = sm.series_id
                      join matches m on m.id = sm.match_id
                      where ts.tournament_id = :t and m.deleted_at is null and (m.player1_id = :u or m.player2_id = :u)
                      order by m.created_at desc, m.id desc limit 1) last
                where last.winner_id = :u
                  and exists (select 1 from tournament_charges c where c.series_id = last.series_id and c.charged)""")
                .param("t", tournamentId).param("u", userId).query(Long.class).optional();
    }

    /** The hero of this player's hand that is their horse; empty when there is none. */
    Optional<Long> in(Long seriesId, Long userId) {
        return jdbc.sql("select character_id from mlbb_horses where series_id = :s and user_id = :u")
                .param("s", seriesId).param("u", userId).query(Long.class).optional();
    }

    /** Writes down that this hero of the hand is the horse. */
    void mark(Long seriesId, Long userId, Long hero) {
        jdbc.sql("""
                insert into mlbb_horses (series_id, user_id, character_id) values (:s, :u, :c)
                on conflict (series_id, user_id) do update set character_id = excluded.character_id""")
                .param("s", seriesId).param("u", userId).param("c", hero).update();
    }

    /** Whether the player has picked this horse in another game still to play: it's for one game. */
    boolean riddenElsewhere(Long tournamentId, Long seriesId, Long userId, Long hero) {
        return jdbc.sql("""
                select exists (select 1 from mlbb_horses h
                  join tournament_series ts on ts.id = h.series_id
                  join mlbb_hand_picks p on p.series_id = h.series_id and p.user_id = h.user_id and p.character_id = h.character_id
                  where ts.tournament_id = :t and h.series_id <> :s and h.user_id = :u and h.character_id = :c
                    and not exists (select 1 from tournament_series_matches sm join matches m on m.id = sm.match_id
                                    where sm.series_id = h.series_id and m.deleted_at is null))""")
                .param("t", tournamentId).param("s", seriesId).param("u", userId).param("c", hero).query(Boolean.class).single();
    }

    /**
     * After a result: every hand already dealt for a game still to play gets its player's horse, or loses one that
     * isn't theirs any more, and the pick of it. Hands dealt later get it as they are dealt. Not where both heroes
     * are in: they have been shown, and the game is on.
     */
    public void settle(Long tournamentId) {
        record Seat(Long series, Long user) {
        }
        List<Seat> seats = jdbc.sql("""
                select ts.id, p.user_id from tournament_series ts
                cross join lateral (values (ts.player1_id), (ts.player2_id)) p (user_id)
                where ts.tournament_id = :t and p.user_id is not null
                  and exists (select 1 from mlbb_hands h where h.series_id = ts.id and h.user_id = p.user_id)
                  and not exists (select 1 from tournament_series_matches sm join matches m on m.id = sm.match_id
                                  where sm.series_id = ts.id and m.deleted_at is null)
                  and (select count(*) from mlbb_hand_picks hp where hp.series_id = ts.id) < 2
                order by ts.id, p.user_id""")
                .param("t", tournamentId).query((rs, n) -> new Seat(rs.getLong(1), rs.getLong(2))).list();
        for (Seat s : seats) {
            jdbc.sql("select id from tournament_series where id = :s for update").param("s", s.series()).query(Long.class).single();
            Long due = due(tournamentId, s.user()).orElse(null);
            Long has = in(s.series(), s.user()).orElse(null);
            if (java.util.Objects.equals(due, has)) continue;
            if (has != null) {
                for (String from : List.of("mlbb_horses", "mlbb_hands", "mlbb_hand_picks")) {
                    jdbc.sql("delete from " + from + " where series_id = :s and user_id = :u and character_id = :c")
                            .param("s", s.series()).param("u", s.user()).param("c", has).update();
                }
            }
            if (due == null) continue;
            int added = jdbc.sql("""
                    insert into mlbb_hands (series_id, user_id, game, position, character_id)
                    select :s, :u, 1, max(position) + 1, :c from mlbb_hands where series_id = :s and user_id = :u and game = 1
                    having max(position) < 8 and not bool_or(character_id = :c)""")
                    .param("s", s.series()).param("u", s.user()).param("c", due).update();
            // Already one of their heroes: nothing extra to ride.
            if (added > 0) mark(s.series(), s.user(), due);
        }
    }
}
