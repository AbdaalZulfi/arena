package com.abdaalrana.arena.tournaments;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.SplittableRandom;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.support.ScriptedRandom;

class TitleDrawTest {

    private static final List<Long> POOL = List.of(1L, 2L, 3L, 4L, 5L);

    @Test
    void anEmptyPoolDrawsNothing() {
        assertThat(TitleDraw.choose(List.of(), List.of(), Set.of(), true, new ScriptedRandom())).isNull();
    }

    @Test
    void aFightTurnBringsBackTheTitleThatWaitedLongest() {
        // Held titles come longest-waiting first.
        assertThat(TitleDraw.choose(POOL, List.of(3L, 2L), Set.of(2L, 3L), true, new ScriptedRandom())).isEqualTo(3L);
    }

    @Test
    void aNewTurnPicksATitleNeverPlayedFor() {
        for (int i = 0; i < 20; i++) {
            Long id = TitleDraw.choose(POOL, List.of(3L), Set.of(1L, 3L), false, new SplittableRandom(i));
            assertThat(id).isIn(2L, 4L, 5L);
        }
    }

    @Test
    void noHolderMeansANewTitleEvenOnAFightTurn() {
        for (int i = 0; i < 20; i++) {
            Long id = TitleDraw.choose(POOL, List.of(), Set.of(1L, 2L), true, new SplittableRandom(i));
            assertThat(id).isIn(3L, 4L, 5L);
        }
    }

    @Test
    void onceAllHaveBeenPlayedForAnyTitleNobodyHolds() {
        for (int i = 0; i < 20; i++) {
            Long id = TitleDraw.choose(POOL, List.of(1L, 2L), new HashSet<>(POOL), false, new SplittableRandom(i));
            assertThat(id).isIn(3L, 4L, 5L);
        }
    }

    @Test
    void whenEveryTitleIsHeldOneOfThemIsDrawn() {
        assertThat(TitleDraw.choose(List.of(1L, 2L), List.of(1L, 2L), Set.of(1L, 2L), false, new SplittableRandom(1)))
                .isIn(1L, 2L);
    }
}
