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
 * Challenge (owner 2026-12-18): call out a title's holder to a best of 5, a title of yours against theirs,
 * played without cards, beside whatever tournament is open. The winner takes the other's title with its
 * power card. Your title on the line is never this card's own title (the card is used up, so there'd be
 * nothing in it to win): you need another one. The card is used up: playing it takes it out of your cards,
 * and nobody holds it until it comes out of its title's pack again (a Challenge that's called off gives
 * it back).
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
        return tournaments.whyNoChallenge(o.leagueId(), o.userId(), card(o.leagueId()).titleId());
    }

    @Override
    public List<Choice> choices(OutsideContext o) {
        return tournaments.challengeable(o.leagueId(), o.userId()).stream()
                .map(h -> new Choice(h.titleId(), h.title(), "Challenge " + name(h.userId()), h.userId(), null)).toList();
    }

    @Override
    public Used use(OutsideContext o, Long titleId) {
        Mine mine = card(o.leagueId());
        Tournament t = tournaments.challenge(o.leagueId(), titleId, o.userId(), mine.titleId());
        // Used up: it leaves your cards.
        cards.take(o.leagueId(), mine.id());
        // Its one match is there once both titles are known; until the holder picks, there's none.
        Long s = series.findByTournamentIdOrderByRoundAscSlotAsc(t.getId()).stream().findFirst().map(TournamentSeries::getId).orElse(null);
        String title = jdbc.sql("select name from titles where id = :t").param("t", titleId).query(String.class).single();
        o.effects().to(Kind.TITLE_CHALLENGED, t.getDefenderUserId());
        String summary = o.me() + " challenged " + name(t.getDefenderUserId()) + " for " + title + ".";
        return new Used(summary, summary, t.getId(), s, t.getDefenderUserId(), null);
    }

    /** This card in the league's game, and the title it belongs to. */
    private record Mine(Long id, Long titleId) {
    }

    private Mine card(Long leagueId) {
        return jdbc.sql("select c.id, c.title_id from cards c join leagues l on l.game_id = c.game_id where l.id = :l and c.key = :k")
                .param("l", leagueId).param("k", key()).query((rs, n) -> new Mine(rs.getLong(1), rs.getLong(2))).single();
    }

    private String name(Long userId) {
        return jdbc.sql("select name from users where id = :u").param("u", userId).query(String.class).optional().orElse("Someone");
    }
}
