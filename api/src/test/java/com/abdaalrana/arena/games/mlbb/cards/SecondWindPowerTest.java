package com.abdaalrana.arena.games.mlbb.cards;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.games.mlbb.cards.powers.SecondWindPower;

/** Which hero Second wind brings back (owner 2026-12-18): at random, one of the game's role if there is one. */
class SecondWindPowerTest {

    @Test
    void aHeroOfTheGamesRoleComesFirst() {
        Random random = new Random(7);
        for (int i = 0; i < 50; i++) {
            assertThat(SecondWindPower.pick(List.of(1L, 2L, 3L, 4L), List.of(3L), random)).isEqualTo(3L);
        }
    }

    @Test
    void atRandomAmongTheOnesOfTheRole() {
        Random random = new Random(7);
        Set<Long> seen = new HashSet<>();
        for (int i = 0; i < 200; i++) seen.add(SecondWindPower.pick(List.of(1L, 2L, 3L, 4L), List.of(2L, 4L), random));
        assertThat(seen).containsExactlyInAnyOrder(2L, 4L);
    }

    @Test
    void anyPlayedHeroWhenNoneIsOfTheRole() {
        Random random = new Random(7);
        Set<Long> seen = new HashSet<>();
        for (int i = 0; i < 200; i++) seen.add(SecondWindPower.pick(List.of(1L, 2L, 3L), List.of(), random));
        assertThat(seen).containsExactlyInAnyOrder(1L, 2L, 3L);
    }

    @Test
    void nothingToBringBack() {
        assertThat(SecondWindPower.pick(List.of(), List.of(), new Random(7))).isNull();
    }
}
