package com.abdaalrana.arena.cards;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Random;

import org.junit.jupiter.api.Test;

class RarityTest {

    @Test
    void aPackIsEvenOddsRareOrLegendary() {
        Random random = new Random(1);
        int legendary = 0;
        for (int i = 0; i < 20_000; i++) if (Rarity.roll(random) == Rarity.LEGENDARY) legendary++;
        assertThat(legendary).isBetween(9_700, 10_300);
    }

    @Test
    void levelsReadBackAsStored() {
        for (Rarity r : Rarity.values()) assertThat(Rarity.ofLevel(r.level())).isEqualTo(r);
    }
}
