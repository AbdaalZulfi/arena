package com.abdaalrana.arena.tournaments;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import com.abdaalrana.arena.tournaments.TitlePoolSync.SeedTitle;

class TitleNamesTest {

    private static final List<String> NAMES = TitlePoolSync.readSeed("seed/mlbb/titles.csv").stream().map(SeedTitle::name).toList();

    /** "Winter Crown", never "The Winter Crown" (owner 2027-01-02). */
    @Test
    void noTitleStartsWithAnArticle() {
        assertThat(NAMES).isNotEmpty().noneMatch(n -> n.matches("(?i)(the|an?) .*"));
        assertThat(NAMES.stream().map(String::toLowerCase)).doesNotHaveDuplicates();
    }

    /** Two words at most for a title in play, but for "Sin of Greed"; a retired one is shortened when it is brought back (owner 2027-01-02). */
    @Test
    void aTitleInPlayIsTwoWordsAtMost() {
        assertThat(TitlePoolSync.readSeed("seed/mlbb/titles.csv").stream().filter(t -> !t.retired()).map(SeedTitle::name))
                .isNotEmpty().allMatch(n -> n.split(" ").length <= 2 || n.matches("Sin of \\w+"));
    }

    @Test
    void everyCardsTitleIsOnTheList() throws IOException {
        try (var in = new ClassPathResource("seed/mlbb/cards.csv").getInputStream()) {
            List<String> lines = new String(in.readAllBytes(), StandardCharsets.UTF_8).lines().skip(1).filter(l -> !l.isBlank()).toList();
            assertThat(lines).isNotEmpty().allSatisfy(l -> assertThat(NAMES).contains(l.split(",")[3]));
        }
    }
}
