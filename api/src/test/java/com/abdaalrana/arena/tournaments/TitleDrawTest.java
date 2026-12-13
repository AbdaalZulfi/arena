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
        assertThat(TitleDraw.choose(List.of(), List.of(), Set.of(), new ScriptedRandom())).isNull();
    }

    @Test
    void aHeldTitleComesBackWhenTheDrawSaysSo() {
        ScriptedRandom r = new ScriptedRandom();
        r.nextDoubles(0.1); // under one in three
        r.nextInts(1);
        assertThat(TitleDraw.choose(POOL, List.of(2L, 4L), Set.of(2L, 4L), r)).isEqualTo(4L);
    }

    @Test
    void otherwiseATitleNeverPlayedFor() {
        ScriptedRandom r = new ScriptedRandom();
        for (int i = 0; i < 20; i++) {
            r.nextDoubles(0.9);
            Long id = TitleDraw.choose(POOL, List.of(2L), Set.of(1L, 2L, 3L), r);
            assertThat(id).isIn(4L, 5L);
        }
    }

    @Test
    void onceAllHaveBeenPlayedForAnyTitleNobodyHolds() {
        for (int i = 0; i < 20; i++) {
            ScriptedRandom r = new ScriptedRandom();
            r.nextDoubles(0.9);
            Long id = TitleDraw.choose(POOL, List.of(1L, 2L), new HashSet<>(POOL), r);
            assertThat(id).isIn(3L, 4L, 5L);
        }
    }

    @Test
    void whenEveryTitleIsHeldOneOfThemIsDrawn() {
        ScriptedRandom r = new ScriptedRandom();
        r.nextDoubles(0.9);
        assertThat(TitleDraw.choose(List.of(1L, 2L), List.of(1L, 2L), Set.of(1L, 2L), r)).isIn(1L, 2L);
    }

    @Test
    void roughlyOneInThreeBringsAHeldTitleBack() {
        SplittableRandom seeded = new SplittableRandom(7);
        int comebacks = 0;
        int runs = 3000;
        for (int i = 0; i < runs; i++) {
            Long id = TitleDraw.choose(POOL, List.of(1L), Set.of(1L), seeded);
            if (id == 1L) comebacks++;
        }
        assertThat(comebacks).isBetween(runs / 3 - 150, runs / 3 + 150);
    }
}
