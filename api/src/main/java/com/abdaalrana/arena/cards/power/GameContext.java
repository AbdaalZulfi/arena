package com.abdaalrana.arena.cards.power;

import com.abdaalrana.arena.tournaments.Tournament;
import com.abdaalrana.arena.tournaments.TournamentEngine.SeriesView;
import com.abdaalrana.arena.tournaments.TournamentSeries;

/**
 * One play in a tournament game, from the side of whoever plays it: the match as it stands, the two
 * players and their names, what they chose (a face-down hero's position, a role, a hero, one of the card's options), and what the
 * play changed (effects, written by the power as it acts).
 */
public record GameContext(Long leagueId, Tournament tournament, TournamentSeries series, SeriesView view, Long userId, Long opponentId,
        String me, String them, Integer position, String role, Long heroId, String option, Effects effects) {

    /** The game being played (1 + the games played). */
    public int game() {
        return view.game();
    }

    public Long seriesId() {
        return series.getId();
    }

    public Long tournamentId() {
        return tournament.getId();
    }

    /** It's a title fight and the player holds the title. */
    public boolean defending() {
        return userId.equals(tournament.getDefenderUserId());
    }

    /** The wins the player started the match with. */
    public int headStart() {
        return userId.equals(series.getPlayer1Id()) ? series.getHeadStart1() : series.getHeadStart2();
    }

    /** The player's wins in this match so far (a head start counts). */
    public int wins() {
        return userId.equals(series.getPlayer1Id()) ? view.wins1() : view.wins2();
    }

    /** Their opponent's wins in this match so far. */
    public int theirWins() {
        return userId.equals(series.getPlayer1Id()) ? view.wins2() : view.wins1();
    }

    /** A match of more than one game. */
    public boolean bestOf() {
        return series.getWinsNeeded() >= 2;
    }
}
