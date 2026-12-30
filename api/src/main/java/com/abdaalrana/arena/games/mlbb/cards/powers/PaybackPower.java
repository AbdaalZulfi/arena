package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.CardPowers;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;

/**
 * Payback: the last card your opponent played on you in this match, played on them: with what they declared
 * with it (the battle spell they named for you is now theirs to take), and a blind pick drawn blind. Never a
 * Payback of theirs, so two can't feed each other; and a Mirror can't bounce it.
 */
@Component
public class PaybackPower extends MlbbGamePower {

    private final JdbcClient jdbc;
    private final ObjectProvider<CardPowers> powers;

    public PaybackPower(JdbcClient jdbc, ObjectProvider<CardPowers> powers) {
        this.jdbc = jdbc;
        this.powers = powers;
    }

    /** Their card to pay back: its key, and the role and option they declared with it ("position|role|hero|option"). */
    private record Last(String key, String request) {
    }

    @Override
    public String key() {
        return "payback";
    }

    @Override
    public Target target() {
        return Target.OPPONENT;
    }

    private Last last(GameContext g) {
        return jdbc.sql("""
                select c.key, coalesce(p.request, '|||') from card_plays p join cards c on c.id = p.card_id
                where p.series_id = :s and p.user_id = :o and p.target_user_id = :u and p.state = 'applied' and c.key <> 'payback'
                order by p.id desc limit 1""")
                .param("s", g.seriesId()).param("o", g.opponentId()).param("u", g.userId())
                .query((rs, n) -> new Last(rs.getString(1), rs.getString(2))).optional().orElse(null);
    }

    private GamePower power(Last last) {
        return last != null && powers.getObject().find(MlbbModule.GAME_ID, last.key()).orElse(null) instanceof GamePower p
                && p.target() == Target.OPPONENT ? p : null;
    }

    @Override
    public String whyNot(GameContext g) {
        Last last = last(g);
        GamePower theirs = power(last);
        if (theirs == null) return "They haven't played a card on you in this match.";
        return theirs.whyNot(as(g, last));
    }

    /** This game from your side, with what they declared with their card. */
    private static GameContext as(GameContext g, Last last) {
        String[] parts = last.request().split("\\|", -1);
        String role = parts.length > 1 && !parts[1].isEmpty() ? parts[1] : null;
        String option = parts.length > 3 && !parts[3].isEmpty() ? parts[3] : null;
        return new GameContext(g.leagueId(), g.tournament(), g.series(), g.view(), g.userId(), g.opponentId(), g.me(), g.them(),
                null, role, null, option, g.effects());
    }

    @Override
    public String apply(GameContext g) {
        Last last = last(g);
        GamePower theirs = power(last);
        if (theirs == null) throw ApiException.conflict("CANT_PLAY", "They haven't played a card on you in this match.");
        return g.me() + " paid " + g.them() + " back. " + theirs.apply(as(g, last));
    }
}
