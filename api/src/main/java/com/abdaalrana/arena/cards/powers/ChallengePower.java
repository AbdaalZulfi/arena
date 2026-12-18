package com.abdaalrana.arena.cards.powers;

import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.CardService;
import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.OutsideContext;
import com.abdaalrana.arena.cards.power.OutsidePower;
import com.abdaalrana.arena.tournaments.Tournament;
import com.abdaalrana.arena.tournaments.TournamentSeries;
import com.abdaalrana.arena.tournaments.TournamentSeriesRepository;
import com.abdaalrana.arena.tournaments.TournamentService;

/**
 * Challenge (owner 2026-12-18): call out a title's holder to a best of 5, your title against theirs,
 * played without cards, beside whatever tournament is open. You need a title of your own to put on the
 * line. The card is used up: playing it takes it out of your cards, and nobody holds it until it comes out
 * of its title's pack again (a Challenge that's called off gives it back).
 */
@Component
public class ChallengePower implements OutsidePower {

    private final TournamentService tournaments;
    private final TournamentSeriesRepository series;
    private final CardService cards;
    private final JdbcClient jdbc;

    public ChallengePower(TournamentService tournaments, TournamentSeriesRepository series, CardService cards, JdbcClient jdbc) {
        this.tournaments = tournaments;
        this.series = series;
        this.cards = cards;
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
        return tournaments.whyNoChallenge(o.leagueId(), o.userId());
    }

    @Override
    public List<Choice> choices(OutsideContext o) {
        return tournaments.challengeable(o.leagueId(), o.userId()).stream()
                .map(h -> new Choice(h.titleId(), h.title(), "Challenge " + name(h.userId()), h.userId(), null)).toList();
    }

    @Override
    public Used use(OutsideContext o, Long titleId) {
        Tournament t = tournaments.challenge(o.leagueId(), titleId, o.userId());
        // Used up: it leaves your cards.
        Long card = jdbc.sql("select c.id from cards c join leagues l on l.game_id = c.game_id where l.id = :l and c.key = :k")
                .param("l", o.leagueId()).param("k", key()).query(Long.class).single();
        cards.take(o.leagueId(), card);
        // Its one match is there once both titles are known; until the holder picks, there's none.
        Long s = series.findByTournamentIdOrderByRoundAscSlotAsc(t.getId()).stream().findFirst().map(TournamentSeries::getId).orElse(null);
        String title = jdbc.sql("select name from titles where id = :t").param("t", titleId).query(String.class).single();
        o.effects().to(Kind.TITLE_CHALLENGED, t.getDefenderUserId());
        String summary = o.me() + " challenged " + name(t.getDefenderUserId()) + " for " + title + ".";
        return new Used(summary, summary, t.getId(), s, t.getDefenderUserId(), null);
    }

    private String name(Long userId) {
        return jdbc.sql("select name from users where id = :u").param("u", userId).query(String.class).optional().orElse("Someone");
    }
}
