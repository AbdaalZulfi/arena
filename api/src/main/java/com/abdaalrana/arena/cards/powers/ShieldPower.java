package com.abdaalrana.arena.cards.powers;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;

/**
 * Shield: at the start of a best-of match in a title fight you defend, you start one win up (it adds to
 * a head start you have), never to a win outright.
 */
@Component
public class ShieldPower implements GamePower {

    private final JdbcClient jdbc;

    public ShieldPower(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public String key() {
        return "shield";
    }

    /** It changes the match's score, so it sits with the cards played on the match: Overrule stops it. */
    @Override
    public Target target() {
        return Target.BOTH;
    }

    @Override
    public String whyNot(GameContext g) {
        if (!g.bestOf() || !g.view().matchIds().isEmpty() || !g.defending()) return "Only at the start of a match where you defend your title.";
        if (g.headStart() + 1 >= g.series().getWinsNeeded()) return "It would win the match without a game.";
        return null;
    }

    @Override
    public String apply(GameContext g) {
        String side = g.userId().equals(g.series().getPlayer1Id()) ? "head_start1" : "head_start2";
        jdbc.sql("update tournament_series set " + side + " = " + side + " + 1 where id = :s").param("s", g.seriesId()).update();
        g.effects().amount(Kind.HEAD_START, g.userId(), 1);
        return g.me() + " raised a Shield: one win up.";
    }
}
