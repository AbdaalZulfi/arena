package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.MatchRemoved;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;
import com.abdaalrana.arena.tournaments.TournamentPlay;

/**
 * Redo: before the next game of a best-of match, the last game, which you lost, is wiped and played
 * again (same role, new hands, none of its cards still in play). The match is removed, never re-derived;
 * the Redo is that game's card for whoever played it. Lose the replay and the wiped game counts again
 * (RedoRule: a double-edged sword, owner 2026-12-18).
 */
@Component
public class RedoPower extends MlbbGamePower {

    private final TournamentHeroes heroes;
    private final TournamentPlay play;
    private final JdbcClient jdbc;
    private final Clock clock;
    private final EventLog events;

    public RedoPower(TournamentHeroes heroes, TournamentPlay play, JdbcClient jdbc, Clock clock, EventLog events) {
        this.heroes = heroes;
        this.play = play;
        this.jdbc = jdbc;
        this.clock = clock;
        this.events = events;
    }

    @Override
    public String key() {
        return "redo";
    }

    /** Played on the match for both: it waits for the other player's answer, and Overrule stops it. */
    @Override
    public Target target() {
        return Target.BOTH;
    }

    @Override
    public String whyNot(GameContext g) {
        List<Long> ids = g.view().matchIds();
        if (!g.bestOf() || ids.isEmpty() || g.userId().equals(winnerOf(ids.get(ids.size() - 1)))) {
            return "Only before a round that follows one you lost in this match.";
        }
        return null;
    }

    @Override
    public int countsFor(GameContext g) {
        return g.game() - 1;
    }

    @Override
    public String apply(GameContext g) {
        List<Long> ids = g.view().matchIds();
        Long last = ids.get(ids.size() - 1);
        jdbc.sql("update matches set deleted_at = :now where id = :m").param("now", Timestamp.from(clock.instant())).param("m", last).update();
        heroes.clearFrom(g.seriesId(), g.game() - 1);
        // The wiped game's cards end with it: none keeps acting in the replay (a Taunt, a Peek, a Ward),
        // and both may play a card in it. A card spent stays spent: its cooldown still counts it.
        jdbc.sql("""
                update card_plays set state = 'cancelled'
                where series_id = :s and game = :g and state in ('applied', 'blocked')""")
                .param("s", g.seriesId()).param("g", g.game() - 1).update();
        events.record(g.leagueId(), g.userId(), "match.deleted", jdbc.sql("select id, match_no, season_id from matches where id = :m").param("m", last)
                .query((rs, n) -> new MatchRemoved(rs.getLong(1), rs.getInt(2), rs.getLong(3))).single());
        play.refresh(g.tournamentId(), g.userId());
        g.effects().match(Kind.GAME_WIPED, last);
        return g.me() + " wiped the last round: it's played again, same role, new hands.";
    }

    private Long winnerOf(Long matchId) {
        return jdbc.sql("select winner_id from matches where id = :m").param("m", matchId).query(Long.class).single();
    }
}
