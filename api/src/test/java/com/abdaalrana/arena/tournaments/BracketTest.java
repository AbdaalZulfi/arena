package com.abdaalrana.arena.tournaments;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.tournaments.Bracket.Result;
import com.abdaalrana.arena.tournaments.Bracket.Standing;

class BracketTest {

    @Test
    void pairsGoRoundTheCircleSoEveryoneLeadsTheirShare() {
        List<long[]> three = Bracket.pairs(List.of(1L, 2L, 3L));
        assertThat(three).containsExactly(new long[] {1, 2}, new long[] {3, 1}, new long[] {2, 3});
        assertThat(Bracket.pairs(List.of(1L, 2L, 3L, 4L, 5L))).hasSize(10);
        assertThat(Bracket.pairs(List.of(1L, 2L))).containsExactly(new long[] {1, 2});
    }

    @Test
    void timesThroughDependOnHowManyPlay() {
        assertThat(Bracket.roundRobinPasses(2)).isEqualTo(3);
        assertThat(Bracket.roundRobinPasses(3)).isEqualTo(3);
        assertThat(Bracket.roundRobinPasses(4)).isEqualTo(2);
        assertThat(Bracket.roundRobinPasses(6)).isEqualTo(1);
        assertThat(Bracket.qualifierPasses(2)).isZero();
        assertThat(Bracket.qualifierPasses(3)).isEqualTo(2);
        assertThat(Bracket.qualifierPasses(5)).isEqualTo(1);
        assertThat(Bracket.ladderSize(2)).isEqualTo(2);
        assertThat(Bracket.ladderSize(3)).isEqualTo(3);
        assertThat(Bracket.ladderSize(8)).isEqualTo(4);
    }

    @Test
    void mostWinsFirstThenHeadToHead() {
        // 3 beats 1, 1 beats 2, 3 beats 2: 3 has 2 wins, 1 has 1, 2 has none.
        List<Standing> t = Bracket.standings(List.of(1L, 2L, 3L), List.of(new Result(1, 3, 3), new Result(1, 2, 1), new Result(2, 3, 3)));
        assertThat(t.stream().map(Standing::player)).containsExactly(3L, 1L, 2L);

        // 1 and 2 both have 2 wins; 2 beat 1, so 2 is above.
        List<Standing> h2h = Bracket.standings(List.of(1L, 2L, 3L),
                List.of(new Result(1, 2, 2), new Result(1, 3, 1), new Result(1, 3, 1), new Result(2, 3, 2), new Result(2, 3, 3)));
        assertThat(h2h.stream().map(Standing::player)).containsExactly(2L, 1L, 3L);
        assertThat(Bracket.topTwoTied(h2h)).isFalse();
    }

    @Test
    void levelPlayersAreSplitByKillsBetweenThem() {
        // 1 and 2 beat each other once; 2 scored more over the two (3-5, 9-4). 3 lost to both.
        List<Standing> t = Bracket.standings(List.of(1L, 2L, 3L), List.of(new Result(1, 2, 1, 5, 4, 1), new Result(2, 1, 2, 9, 3, 2),
                new Result(1, 3, 1, 20, 0, 3), new Result(2, 3, 2, 1, 0, 4)));
        assertThat(t.stream().map(Standing::player)).containsExactly(2L, 1L, 3L);
        assertThat(Bracket.topTwoTied(t)).isTrue(); // a round robin still plays its decider

        // Level on those too: the whole stage counts.
        List<Standing> all = Bracket.standings(List.of(1L, 2L, 3L), List.of(new Result(1, 2, 1, 5, 3, 1), new Result(2, 1, 2, 5, 3, 2),
                new Result(1, 3, 1, 2, 1, 3), new Result(2, 3, 2, 8, 1, 4)));
        assertThat(all.stream().map(Standing::player)).containsExactly(2L, 1L, 3L);
    }

    @Test
    void levelOnEveryMarginTheMostKillsThenTheLastToWinGoesFirst() {
        // 1-1 and 8-8 between them, +3 each over the stage, but 2 scored more.
        List<Standing> kills = Bracket.standings(List.of(1L, 2L, 3L), List.of(new Result(1, 2, 1, 5, 3, 1), new Result(2, 1, 2, 5, 3, 2),
                new Result(1, 3, 1, 3, 0, 3), new Result(2, 3, 2, 5, 2, 4)));
        assertThat(kills.stream().map(Standing::player)).containsExactly(2L, 1L, 3L);

        // Level on everything: 2 won their last meeting. The same the other way round, whoever joined first.
        Result first = new Result(1, 2, 1, 5, 3, 1);
        Result last = new Result(2, 1, 2, 5, 3, 2);
        assertThat(Bracket.standings(List.of(1L, 2L), List.of(first, last)).stream().map(Standing::player)).containsExactly(2L, 1L);
        assertThat(Bracket.standings(List.of(2L, 1L), List.of(last, first)).stream().map(Standing::player)).containsExactly(2L, 1L);
        assertThat(Bracket.standings(List.of(2L, 1L), List.of(new Result(2, 1, 2, 5, 3, 1), new Result(1, 2, 1, 5, 3, 2))).stream()
                .map(Standing::player)).containsExactly(1L, 2L);
    }

    @Test
    void everyPossibleResultOfTwoMeetingsPutsSomeoneInFrontWhoeverJoinedFirst() {
        for (int w1 = 1; w1 <= 2; w1++) for (int w2 = 1; w2 <= 2; w2++) for (int a = 0; a <= 5; a++) for (int b = 0; b <= 5; b++)
            for (int c = 0; c <= 5; c++) for (int d = 0; d <= 5; d++) {
                List<Result> results = List.of(new Result(1, 2, w1, a, b, 1), new Result(1, 2, w2, c, d, 2));
                assertThat(Bracket.standings(List.of(1L, 2L), results).get(0).player())
                        .isEqualTo(Bracket.standings(List.of(2L, 1L), results).get(0).player());
            }
    }

    @Test
    void aCircleOfWinsIsATieAtTheTop() {
        List<Standing> t = Bracket.standings(List.of(1L, 2L, 3L), List.of(new Result(1, 2, 1, 5, 3, 1), new Result(2, 3, 2, 5, 3, 2),
                new Result(3, 1, 3, 5, 3, 3)));
        assertThat(Bracket.topTwoTied(t)).isTrue();
        assertThat(t.stream().map(Standing::player)).containsExactly(3L, 2L, 1L); // the last to win first
    }
}
