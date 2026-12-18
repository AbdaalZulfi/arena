package com.abdaalrana.arena.cards.powers;

import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.OutsideContext;
import com.abdaalrana.arena.cards.power.OutsidePower;
import com.abdaalrana.arena.tournaments.Tournament;
import com.abdaalrana.arena.tournaments.TournamentSeriesRepository;
import com.abdaalrana.arena.tournaments.TournamentService;

/**
 * Challenge (phase 5): call out a title's holder to a one-off best of 3 for it, live at once, when no
 * tournament is on. Only the title is on the line (owner decision 2026-12-18).
 */
@Component
public class ChallengePower implements OutsidePower {

    private final TournamentService tournaments;
    private final TournamentSeriesRepository series;
    private final JdbcClient jdbc;

    public ChallengePower(TournamentService tournaments, TournamentSeriesRepository series, JdbcClient jdbc) {
        this.tournaments = tournaments;
        this.series = series;
        this.jdbc = jdbc;
    }

    @Override
    public String key() {
        return "challenge";
    }

    @Override
    public String prompt() {
        return "Challenge whom?";
    }

    @Override
    public String whyNot(OutsideContext o) {
        return tournaments.whyNoChallenge(o.leagueId());
    }

    @Override
    public List<Choice> choices(OutsideContext o) {
        return tournaments.challengeable(o.leagueId(), o.userId()).stream()
                .map(h -> new Choice(h.titleId(), h.title(), "Challenge " + name(h.userId()), h.userId(), null)).toList();
    }

    @Override
    public Used use(OutsideContext o, Long titleId) {
        Tournament t = tournaments.challenge(o.leagueId(), titleId, o.userId(), false);
        Long s = series.findByTournamentIdOrderByRoundAscSlotAsc(t.getId()).get(0).getId();
        String title = jdbc.sql("select name from titles where id = :t").param("t", titleId).query(String.class).single();
        o.effects().to(Kind.TITLE_CHALLENGED, t.getDefenderUserId());
        String summary = o.me() + " challenged " + name(t.getDefenderUserId()) + " for " + title + ".";
        return new Used(summary, summary, t.getId(), s, t.getDefenderUserId(), null);
    }

    private String name(Long userId) {
        return jdbc.sql("select name from users where id = :u").param("u", userId).query(String.class).optional().orElse("Someone");
    }
}
