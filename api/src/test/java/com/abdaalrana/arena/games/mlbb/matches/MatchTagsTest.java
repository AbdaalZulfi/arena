package com.abdaalrana.arena.games.mlbb.matches;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.games.mlbb.matches.MatchTags.Played;
import com.abdaalrana.arena.tags.TagCount;

class MatchTagsTest {

    private static Played win(long winner, long loser, int kills, int deaths) {
        return new Played(winner, loser, winner, kills, deaths, 10, 20, "Tank");
    }

    private static TagCount tag(List<Played> matches, String key) {
        return MatchTags.of(matches).stream().filter(t -> t.tag().key().equals(key)).findFirst().orElseThrow();
    }

    private static List<Played> times(int n, Played m) {
        return new ArrayList<>(java.util.Collections.nCopies(n, m));
    }

    @Test
    void nothingPlayedNothingEarned() {
        assertThat(MatchTags.of(List.of())).allMatch(t -> !t.earned(1L)).extracting(t -> t.tag().key()).doesNotHaveDuplicates();
    }

    @Test
    void aStreakIsKeptOnceEarnedAndWhoeverEndsItIsASpoiler() {
        List<Played> m = times(5, win(1, 2, 3, 0));
        assertThat(tag(m, "blazing").earned(1L)).isTrue();
        assertThat(tag(m, "flawless").earned(1L)).isTrue();
        assertThat(tag(m, "spoiler").earned(2L)).isFalse();
        m.add(win(2, 1, 3, 2));
        assertThat(tag(m, "blazing").earned(1L)).isTrue();
        assertThat(tag(m, "spoiler").earned(2L)).isTrue();
        assertThat(tag(m, "comeback").earned(2L)).isTrue();
        assertThat(tag(m, "hunter").of(2L)).isEqualTo(1);
        assertThat(tag(m, "clutch").of(2L)).isEqualTo(1);
        assertThat(tag(m, "heartbroken").of(1L)).isEqualTo(1);
    }

    @Test
    void aDeathEndsACleanRunButNotAWinStreak() {
        List<Played> m = times(4, win(1, 2, 3, 0));
        m.add(win(1, 2, 3, 1));
        m.add(win(1, 2, 3, 0));
        assertThat(tag(m, "flawless").of(1L)).isEqualTo(4);
        assertThat(tag(m, "blazing").of(1L)).isEqualTo(6);
        assertThat(tag(m, "phantom").of(1L)).isEqualTo(5);
    }

    /** Matches 22, 30 and 31 were won with fewer kills: the winner is the stored one. */
    @Test
    void theStoredWinnerCountsNotTheKills() {
        List<Played> m = List.of(new Played(1, 2, 2, 3, 1, 10, 20, "Mage"));
        assertThat(tag(m, "thief").earned(2L)).isTrue();
        assertThat(tag(m, "firstblood").earned(1L)).isFalse();
        assertThat(tag(m, "reaper").of(1L)).isEqualTo(3);
        assertThat(tag(m, "reaper").of(2L)).isEqualTo(1);
    }

    @Test
    void beatingTheSamePlayerIsARunAgainstThemAlone() {
        List<Played> m = times(6, win(1, 2, 3, 0));
        m.add(win(3, 1, 3, 0));
        m.addAll(times(4, win(1, 2, 3, 0)));
        assertThat(tag(m, "tyrant").earned(1L)).isTrue();
        assertThat(tag(m, "savage").earned(1L)).isFalse();
        m.add(win(2, 1, 3, 0));
        m.add(win(1, 2, 3, 0));
        assertThat(tag(m, "tyrant").of(1L)).isEqualTo(10);
    }

    @Test
    void masterNeedsEveryRoleAndHeroesCountOnce() {
        List<Played> m = new ArrayList<>();
        String[] roles = {"Fighter", "Tank", "Assassin", "Mage", "Marksman", "Support"};
        for (int i = 0; i < 5; i++) for (int k = 0; k < 10; k++) m.add(new Played(1, 2, 1, 3, 0, i, 50 + i, roles[i]));
        assertThat(tag(m, "master").of(1L)).isZero();
        for (int k = 0; k < 10; k++) m.add(new Played(2, 1, 1, 0, 3, 50, 5, roles[5]));
        assertThat(tag(m, "master").earned(1L)).isTrue();
        assertThat(tag(m, "hoarder").of(1L)).isEqualTo(6);
        assertThat(tag(m, "specialist").earned(1L)).isTrue();
        assertThat(tag(m, "explorer").of(2L)).isEqualTo(5);
        assertThat(tag(m, "cursed").earned(2L)).isTrue();
    }
}
