package com.abdaalrana.arena.games.mlbb.matches;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.games.mlbb.matches.SeasonChampion.Played;

/** A season's champion is always earned, never the first name in the list. */
class SeasonChampionTest {

    private static Played win(long winner, long loser, int kills, int deaths) {
        return new Played(winner, loser, winner, kills, deaths);
    }

    @Test
    void nobodyPlayedNobodyWon() {
        assertThat(SeasonChampion.of(List.of())).isEmpty();
    }

    @Test
    void mostWinsThenWinRate() {
        assertThat(SeasonChampion.of(List.of(win(1, 2, 3, 0), win(1, 2, 3, 0), win(2, 3, 5, 0)))).contains(1L);
        // 1 and 2 both have two wins; 1 lost twice, 2 once.
        assertThat(SeasonChampion.of(List.of(win(1, 3, 5, 0), win(1, 3, 5, 0), win(3, 1, 1, 0), win(3, 2, 1, 0), win(2, 3, 1, 0),
                win(2, 1, 1, 0), win(3, 1, 1, 0), win(3, 1, 1, 0), win(2, 3, 1, 0)))).contains(3L);
    }

    @Test
    void levelPlayersAreSplitByWinsAgainstEachOtherThenKills() {
        // 1 and 2: two wins, one loss each. 2 beat 1, though 1 has far more kills.
        assertThat(SeasonChampion.of(List.of(win(2, 1, 1, 0), win(1, 3, 5, 0), win(1, 4, 5, 0), win(2, 3, 1, 0), win(3, 2, 1, 0))))
                .contains(2L);
        // One each against each other: 1 has the better kills.
        assertThat(SeasonChampion.of(List.of(win(2, 1, 1, 0), win(1, 2, 4, 1)))).contains(1L);
        // Level on everything: the last one to win.
        assertThat(SeasonChampion.of(List.of(win(1, 2, 2, 1), win(2, 1, 2, 1)))).contains(2L);
    }
}
