package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/**
 * Old Wounds: your opponent's hand is dealt again from the heroes they've lost with this season, where the
 * round's role and the bans allow; the rest is dealt as usual.
 */
@Component
public class OldWoundsPower extends ShufflePower {

    private final JdbcClient jdbc;

    public OldWoundsPower(TournamentHeroes heroes, JdbcClient jdbc) {
        super(heroes);
        this.jdbc = jdbc;
    }

    @Override
    public String key() {
        return "oldwounds";
    }

    @Override
    protected List<Long> prefer(GameContext g) {
        return jdbc.sql("""
                select distinct case when m.player1_id = :u then m.character1_id else m.character2_id end
                from matches m join seasons s on s.id = m.season_id
                where s.league_id = :l and s.current and m.deleted_at is null and m.winner_id <> :u
                  and (m.player1_id = :u or m.player2_id = :u)""")
                .param("u", g.opponentId()).param("l", g.leagueId()).query(Long.class).list().stream().filter(java.util.Objects::nonNull).toList();
    }

    @Override
    protected String said(GameContext g) {
        return g.me() + " opened Old Wounds: " + g.them() + "'s hand is dealt from heroes they've lost with.";
    }
}
