package com.abdaalrana.arena.tags;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.tags.LeagueTags.Held;
import com.abdaalrana.arena.tags.LeagueTags.Won;

class LeagueTagsTest {

    private static final Instant T0 = Instant.parse("2027-01-01T00:00:00Z");

    private static TagCount tag(List<TagCount> tags, String key) {
        return tags.stream().filter(t -> t.tag().key().equals(key)).findFirst().orElseThrow();
    }

    private static Instant day(int n) {
        return T0.plusSeconds(86_400L * n);
    }

    @Test
    void tournamentsInARowAreNotBrokenByAChallenge() {
        List<Won> t = new ArrayList<>();
        for (int i = 0; i < 3; i++) t.add(new Won("climb", 1L));
        t.add(new Won("challenge", 2L));
        for (int i = 0; i < 3; i++) t.add(new Won("bounty", 1L));
        List<TagCount> tags = LeagueTags.of(t, List.of(), List.of());
        assertThat(tag(tags, "dynasty").earned(1L)).isTrue();
        assertThat(tag(tags, "conqueror").of(1L)).isEqualTo(2);
        assertThat(tag(tags, "duelist").of(2L)).isEqualTo(1);
        assertThat(tag(tags, "victor").earned(2L)).isFalse();

        t.add(4, new Won("climb", 2L));
        assertThat(tag(LeagueTags.of(t, List.of(), List.of()), "dynasty").of(1L)).isEqualTo(3);
    }

    @Test
    void titlesHeldTakenAndDefended() {
        List<Held> holds = List.of(new Held(1L, 1L, day(1), day(3), 0), new Held(2L, 1L, day(2), null, 3), new Held(1L, 2L, day(3), null, 0),
                new Held(3L, 1L, day(3), null, 0));
        List<TagCount> tags = LeagueTags.of(List.of(), holds, List.of());
        assertThat(tag(tags, "collector").of(1L)).isEqualTo(2);
        assertThat(tag(tags, "kingslayer").of(2L)).isEqualTo(1);
        assertThat(tag(tags, "kingslayer").of(1L)).isZero();
        assertThat(tag(tags, "guardian").earned(1L)).isTrue();
    }

    @Test
    void seasonsInARow() {
        assertThat(tag(LeagueTags.of(List.of(), List.of(), Arrays.asList(1L, 1L, null, 1L)), "emperor").of(1L)).isEqualTo(2);
        assertThat(tag(LeagueTags.of(List.of(), List.of(), List.of(2L, 1L, 1L, 1L)), "emperor").earned(1L)).isTrue();
    }

    @Test
    void youWearWhatYouChoseElseTheHardestButNeverAJoke() {
        TagCount hard = new TagCount(new Tag("hard", "Hard", Tag.EPIC, "", 5), Map.of(1L, 5, 2L, 4));
        TagCount easy = new TagCount(new Tag("easy", "Easy", Tag.COMMON, "", 1), Map.of(1L, 1));
        TagCount joke = new TagCount(new Tag("joke", "Joke", Tag.COMMON, "", 1, true), Map.of(1L, 1, 2L, 1));
        List<TagCount> all = List.of(hard, easy, joke);
        assertThat(TagService.resolve(1L, null, all).key()).isEqualTo("hard");
        assertThat(TagService.resolve(1L, "easy", all).key()).isEqualTo("easy");
        assertThat(TagService.resolve(1L, "none", all)).isNull();
        assertThat(TagService.resolve(2L, null, all)).isNull();
        assertThat(TagService.resolve(2L, "joke", all).key()).isEqualTo("joke");
        assertThat(TagService.resolve(2L, "hard", all)).isNull();
    }
}
