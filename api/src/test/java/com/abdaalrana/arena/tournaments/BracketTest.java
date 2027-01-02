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
        assertThat(Bracket.ladderRounds(2)).isEqualTo(10);
        assertThat(Bracket.ladderRounds(3)).isEqualTo(6);
        assertThat(Bracket.ladderRounds(4)).isEqualTo(4);
        assertThat(Bracket.ladderRounds(5)).isEqualTo(3);
        assertThat(Bracket.ladderRounds(7)).isEqualTo(2);
        assertThat(Bracket.knockoutSize(2)).isEqualTo(2);
        assertThat(Bracket.knockoutSize(3)).isEqualTo(3);
        assertThat(Bracket.knockoutSize(8)).isEqualTo(4);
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

    // ------------------------------------------------------------------ The Joust (owner 2027-01-02)

    @Test
    void aChargedGameTakesAWinFromTheLoserIfThereIsOneToTake() {
        // 1 beats 2 and 3 beats 2 in round 1; then 2 charges at 1 and wins: 2 has two, 1 has none.
        Result a = new Result(1, 2, 1, 5, 3, 1);
        Result b = new Result(3, 2, 3, 5, 3, 2);
        Result charge = new Result(2, 1, 2, 5, 3, 3, true);
        List<Standing> t = Bracket.standings(List.of(1L, 2L, 3L), List.of(a, b, charge));
        assertThat(t.stream().map(Standing::player)).containsExactly(2L, 3L, 1L);
        assertThat(t.stream().map(Standing::wins)).containsExactly(2, 1, 0);
        // Whoever wins the game takes it, also the one who was charged at.
        assertThat(Bracket.standings(List.of(1L, 2L, 3L), List.of(a, b, new Result(2, 1, 1, 5, 3, 3, true))).get(0).wins()).isEqualTo(2);
        // Nothing to take yet: just the win. It counts by when it was played, wherever it is in the list.
        assertThat(Bracket.standings(List.of(1L, 2L), List.of(new Result(1, 2, 2, 5, 3, 9), new Result(1, 2, 1, 5, 3, 4, true))).stream()
                .map(Standing::wins)).containsExactlyInAnyOrder(1, 1);
    }

    @Test
    void theLastRoundHasTheChargesAndEveryPairOfIt() {
        assertThat(Bracket.joustFirst(List.of(1L, 2L))).hasSize(2);
        assertThat(Bracket.joustFirst(List.of(1L, 2L, 3L))).hasSize(2).allSatisfy(r -> assertThat(r).hasSize(3));
        assertThat(Bracket.joustFirst(List.of(1L, 2L, 3L, 4L))).hasSize(1).allSatisfy(r -> assertThat(r).hasSize(6));
        assertThat(Bracket.joustLast(List.of(1L, 2L, 3L, 4L))).hasSize(6);
        // From five on everyone meets once in all, split over the two rounds, as many games each.
        for (int n = 5; n <= 10; n++) {
            List<Long> players = java.util.stream.LongStream.rangeClosed(1, n).boxed().toList();
            List<long[]> first = Bracket.joustFirst(players).get(0);
            List<long[]> last = Bracket.joustLast(players);
            assertThat(first.size() + last.size()).isEqualTo(n * (n - 1) / 2);
            assertThat(last.size()).isGreaterThanOrEqualTo(first.size());
            for (long p : players) assertThat(first.stream().filter(g -> g[0] == p || g[1] == p).count()).isEqualTo(n < 10 ? 2 : 4);
            java.util.Set<String> seen = new java.util.HashSet<>();
            for (List<long[]> round : List.of(first, last)) for (long[] g : round) assertThat(seen.add(Math.min(g[0], g[1]) + "-" + Math.max(g[0], g[1]))).isTrue();
        }
        assertThat(Bracket.joustEndsOnTop(4)).isTrue();
        assertThat(Bracket.joustEndsOnTop(5)).isFalse();
    }

    @Test
    void levelOnWinsAtTheEndOfAJoustIsOneMoreGameWhoeverWonBetweenThem() {
        // 1 and 2 on two wins each; 1 beat 2, which put 1 in front in a plain round robin.
        List<Standing> t = Bracket.standings(List.of(1L, 2L, 3L), List.of(new Result(1, 2, 1, 5, 3, 1), new Result(1, 3, 1, 5, 3, 2),
                new Result(2, 3, 2, 5, 3, 3), new Result(2, 3, 2, 5, 3, 4)));
        assertThat(Bracket.topTwoTied(t)).isFalse();
        assertThat(Bracket.levelOnTop(t)).isTrue();
    }

    @Test
    void luckyLivesAreDealtByThreeFairDice() {
        // Every way three dice can land: 216, each as likely as the next.
        java.util.Map<Integer, Integer> ways = new java.util.TreeMap<>();
        for (int a = 0; a < 6; a++) for (int b = 0; b < 6; b++) for (int c = 0; c < 6; c++) ways.merge(Bracket.livesOf(a, b, c), 1, Integer::sum);
        // Three skulls (6) and three swords (14) are 1 in 27 each; 10 is 7 in 27; 7 and 13 cannot come up.
        assertThat(ways).containsExactly(java.util.Map.entry(Bracket.LIVES_DUD, 8), java.util.Map.entry(8, 24), java.util.Map.entry(9, 48),
                java.util.Map.entry(10, 56), java.util.Map.entry(11, 48), java.util.Map.entry(12, 24), java.util.Map.entry(14, 8));
        // From 10: a skull is one fewer, a 0 nothing, swords one more.
        assertThat(Bracket.livesOf(0, 2, 3)).isEqualTo(9);
        assertThat(Bracket.livesOf(5, 4, 3)).isEqualTo(12);
        assertThat(Bracket.livesOf(1, 0, 2)).isEqualTo(8);
        assertThat(Bracket.livesOf(1, 2, 4)).isEqualTo(10);
        assertThat(Bracket.livesOf(2, 3, 3)).isEqualTo(10);
        assertThat(Bracket.livesOf(0, 1, 1)).isEqualTo(6);
    }

    @Test
    void inARoundOfLuckyLivesEveryoneStillInPlaysEveryoneElse() {
        List<Long> three = List.of(1L, 2L, 3L);
        // The same three games every round, each round starting with another pair.
        assertThat(Bracket.roundPairs(three, 1)).containsExactly(new long[] {1, 2}, new long[] {3, 1}, new long[] {2, 3});
        assertThat(Bracket.roundPairs(three, 2)).containsExactly(new long[] {3, 1}, new long[] {2, 3}, new long[] {1, 2});
        assertThat(Bracket.roundPairs(three, 3)).containsExactly(new long[] {2, 3}, new long[] {1, 2}, new long[] {3, 1});
        assertThat(Bracket.roundPairs(three, 4)).containsExactly(new long[] {1, 2}, new long[] {3, 1}, new long[] {2, 3});
        // The last two left play one game a round.
        assertThat(Bracket.roundPairs(List.of(1L, 3L), 5)).containsExactly(new long[] {1, 3});
        assertThat(Bracket.roundPairs(List.of(1L, 2L, 3L, 4L), 1)).hasSize(6);
    }

    /** Players 1 and 2 with these lives after one game: kills are player 1's and player 2's. */
    private static List<Integer> after(int lives1, int lives2, long winner, int kills1, int kills2) {
        return afterIn(1, lives1, lives2, winner, kills1, kills2);
    }

    private static List<Integer> afterIn(int round, int lives1, int lives2, long winner, int kills1, int kills2) {
        return Bracket.lives(List.of(1L, 2L), java.util.Map.of(1L, lives1, 2L, lives2),
                List.of(new Bracket.LivesGame(round, 1, 2, winner, kills1, kills2, 1))).stream().map(Bracket.Lives::left).toList();
    }

    @Test
    void everyDeathCostsALifeTheWinnersToo() {
        assertThat(after(8, 9, 1, 3, 2)).containsExactly(6, 6);
        // Three deaths are three lives, and nothing on top.
        assertThat(after(8, 9, 2, 0, 3)).containsExactly(5, 9);
    }

    @Test
    void theLastLifeIsOnlyLostByLosingTheGame() {
        // Won with as many deaths as lives, or more: still in, with one.
        assertThat(after(2, 9, 1, 3, 2)).containsExactly(1, 6);
        assertThat(after(1, 9, 1, 3, 2)).containsExactly(1, 6);
        // The same deaths in a game lost: out, and never below zero.
        assertThat(after(2, 9, 2, 1, 2)).containsExactly(0, 8);
        assertThat(after(1, 9, 2, 1, 3)).containsExactly(0, 8);
        // Both on their last life: one is always left.
        assertThat(after(1, 1, 2, 2, 2)).containsExactly(0, 1);
    }

    @Test
    void losingWithoutDyingCostsOneLife() {
        assertThat(after(8, 9, 1, 0, 0)).containsExactly(8, 8);
        assertThat(after(8, 1, 1, 0, 0)).containsExactly(8, 0);
        // The winner is who was recorded, whatever the kills say.
        assertThat(after(8, 9, 2, 2, 1)).containsExactly(7, 7);
        assertThat(after(8, 9, 2, 2, 0)).containsExactly(7, 7);
    }

    @Test
    void fromRoundFourALossCostsAtLeastTwoLives() {
        // Round 3 is still as before.
        assertThat(afterIn(3, 8, 9, 1, 1, 0)).containsExactly(8, 8);
        // No deaths or one: two lives. Two are two, and more cost what they are.
        assertThat(afterIn(4, 8, 9, 1, 0, 0)).containsExactly(8, 7);
        assertThat(afterIn(4, 8, 9, 1, 1, 0)).containsExactly(8, 7);
        assertThat(afterIn(4, 8, 9, 1, 2, 0)).containsExactly(8, 7);
        assertThat(afterIn(5, 8, 9, 2, 1, 4)).containsExactly(4, 8);
        // The winner pays only for their own deaths, and a loser on one life goes out at zero.
        assertThat(afterIn(4, 8, 1, 1, 1, 1)).containsExactly(7, 0);
    }

    @Test
    void afterTheLastRoundTheMostLivesWinsAndTwoLevelPlayForIt() {
        List<Bracket.LivesGame> games = List.of(new Bracket.LivesGame(1, 1, 2, 1, 1, 0, 10),
                new Bracket.LivesGame(1, 2, 3, 2, 3, 1, 20), new Bracket.LivesGame(1, 3, 1, 3, 1, 0, 30));
        assertThat(Bracket.livesTop(List.of(new Bracket.Lives(1, 9, 3, null), new Bracket.Lives(2, 9, 2, null), new Bracket.Lives(3, 9, 0, 4)), games)).containsExactly(1L);
        assertThat(Bracket.livesTop(List.of(new Bracket.Lives(1, 9, 3, null), new Bracket.Lives(2, 9, 2, null), new Bracket.Lives(3, 9, 3, null)), games)).containsExactly(3L, 1L);
        // All three level: 2 has the most kills (3), then 3 over 1 (2 to 1).
        assertThat(Bracket.livesTop(List.of(new Bracket.Lives(1, 9, 3, null), new Bracket.Lives(2, 9, 3, null), new Bracket.Lives(3, 9, 3, null)), games)).containsExactly(2L, 3L);
        // Level on kills as well: who won last.
        assertThat(Bracket.livesTop(List.of(new Bracket.Lives(1, 9, 3, null), new Bracket.Lives(2, 9, 3, null)),
                List.of(new Bracket.LivesGame(1, 1, 2, 1, 1, 0, 10), new Bracket.LivesGame(2, 1, 2, 2, 0, 1, 20)))).containsExactly(2L, 1L);
    }

    @Test
    void livesAreCountedInTheOrderTheGamesWerePlayed() {
        List<Long> three = List.of(1L, 2L, 3L);
        java.util.Map<Long, Integer> dealt = java.util.Map.of(1L, 3, 2L, 10, 3L, 10);
        // 1 wins on two lives lost (one left), then loses: out in round 2. Given in the wrong order on purpose.
        List<Bracket.Lives> table = Bracket.lives(three, dealt, List.of(
                new Bracket.LivesGame(2, 1, 3, 3, 0, 1, 20), new Bracket.LivesGame(1, 1, 2, 1, 3, 2, 10)));
        assertThat(table.stream().map(Bracket.Lives::left)).containsExactly(0, 7, 10);
        assertThat(table.get(0).outInRound()).isEqualTo(2);
        assertThat(table.get(1).outInRound()).isNull();
        // Somebody already out doesn't come back by a game they won after it.
        List<Bracket.Lives> late = Bracket.lives(three, dealt, List.of(
                new Bracket.LivesGame(1, 1, 2, 2, 0, 3, 10), new Bracket.LivesGame(1, 1, 3, 1, 3, 0, 20)));
        assertThat(late.stream().map(Bracket.Lives::left)).containsExactly(0, 10, 7);
        assertThat(late.get(0).outInRound()).isEqualTo(1);
    }

    @Test
    void luckyLivesAlwaysComesDownToOnePlayer() {
        // Whatever the dice and the scores, however few kills: one left, never none, and no endless tournament.
        java.util.Random random = new java.util.Random(7);
        for (int run = 0; run < 2000; run++) {
            java.util.Map<Long, Integer> dealt = new java.util.HashMap<>();
            for (long p = 1; p <= 3; p++) dealt.put(p, Bracket.livesOf(random.nextInt(6), random.nextInt(6), random.nextInt(6)));
            List<Long> three = List.of(1L, 2L, 3L);
            List<Bracket.LivesGame> games = new java.util.ArrayList<>();
            List<Long> in = three;
            for (int round = 1; in.size() > 1; round++) {
                assertThat(round).isLessThan(43);
                for (long[] pair : Bracket.roundPairs(in, round)) {
                    List<Long> still = in;
                    if (!still.contains(pair[0]) || !still.contains(pair[1])) continue;
                    boolean first = random.nextBoolean();
                    int most = run % 2 == 0 ? 4 : 1; // every other run: nobody ever dies
                    games.add(new Bracket.LivesGame(round, pair[0], pair[1], first ? pair[0] : pair[1], random.nextInt(most), random.nextInt(most), games.size()));
                    in = Bracket.lives(three, dealt, games).stream().filter(Bracket.Lives::in).map(Bracket.Lives::player).toList();
                }
            }
            assertThat(in).hasSize(1);
        }
    }

    private static Bracket.HillGame onHill(long king, long challenger, long winner) {
        return new Bracket.HillGame(king, challenger, winner);
    }

    @Test
    void theBestOfTheTableIsKingAndTheOthersLineUpBehindInTheirOrder() {
        Bracket.Hill hill = Bracket.hill(List.of(3L, 1L, 2L, 4L), List.of());
        assertThat(hill.king()).isEqualTo(3);
        assertThat(hill.line()).containsExactly(1L, 2L, 4L);
        assertThat(hill.wins()).containsOnly(java.util.Map.entry(1L, 0), java.util.Map.entry(2L, 0), java.util.Map.entry(3L, 0), java.util.Map.entry(4L, 0));
        assertThat(hill.champion()).isNull();
    }

    @Test
    void theLoserGoesToTheBackOfTheLineAndOnlyAWinAsKingCounts() {
        List<Long> order = List.of(1L, 2L, 3L, 4L);
        Bracket.Hill kept = Bracket.hill(order, List.of(onHill(1, 2, 1)));
        assertThat(kept.king()).isEqualTo(1);
        assertThat(kept.line()).containsExactly(3L, 4L, 2L);
        assertThat(kept.wins()).containsEntry(1L, 1);
        // 3 takes the hill: that is no win as king, and 1 keeps the one they had.
        Bracket.Hill taken = Bracket.hill(order, List.of(onHill(1, 2, 1), onHill(1, 3, 3)));
        assertThat(taken.king()).isEqualTo(3);
        assertThat(taken.line()).containsExactly(4L, 2L, 1L);
        assertThat(taken.wins()).containsEntry(1L, 1).containsEntry(3L, 0);
    }

    @Test
    void threeWinsAsKingTakeTheTitleHoweverOftenTheHillWasLostInBetween() {
        List<Bracket.HillGame> games = new java.util.ArrayList<>(List.of(
                onHill(1, 2, 1), onHill(1, 3, 1), onHill(1, 2, 2), onHill(2, 3, 2), onHill(2, 1, 1)));
        Bracket.Hill before = Bracket.hill(List.of(1L, 2L, 3L), games);
        assertThat(before.champion()).isNull();
        assertThat(before.wins()).containsEntry(1L, 2).containsEntry(2L, 1);
        games.add(onHill(1, 3, 1));
        assertThat(Bracket.hill(List.of(1L, 2L, 3L), games).champion()).isEqualTo(1);
    }

    @Test
    void onceTheHillIsPlayedOnItsOrderStays() {
        List<Bracket.HillGame> games = List.of(onHill(2, 1, 1));
        assertThat(Bracket.hillOrder(List.of(1L, 2L, 3L), List.of())).containsExactly(1L, 2L, 3L);
        // A kill fixed later turns the table round: 2 was still king first, and 1 came up first.
        assertThat(Bracket.hillOrder(List.of(1L, 3L, 2L), games)).containsExactly(2L, 1L, 3L);
    }

    @Test
    void withTwoTheyPlayEachOtherUntilOneHasThreeWinsAsKing() {
        List<Bracket.HillGame> games = List.of(onHill(1, 2, 2), onHill(2, 1, 2), onHill(2, 1, 2));
        assertThat(Bracket.hill(List.of(1L, 2L), games).line()).containsExactly(1L);
        assertThat(Bracket.hill(List.of(1L, 2L), games).champion()).isNull();
    }

    // ------------------------------------------------------------------ The Climb (owner 2027-01-02)

    private static final List<Long> THREE = List.of(1L, 2L, 3L);

    /** Games in the order they were played, each as {winner, loser}. */
    private static List<Bracket.LadderGame> climbed(long[]... wins) {
        List<Bracket.LadderGame> out = new java.util.ArrayList<>();
        for (long[] w : wins) {
            // Who is player 1 makes no difference.
            boolean first = out.size() % 2 == 0;
            out.add(new Bracket.LadderGame(first ? w[0] : w[1], first ? w[1] : w[0], w[0], out.size() + 1));
        }
        return out;
    }

    private static long[] beat(long winner, long loser) {
        return new long[] {winner, loser};
    }

    private static List<Integer> steps(List<Bracket.LadderGame> games) {
        Bracket.Ladder l = Bracket.ladder(THREE, games);
        return THREE.stream().map(l.steps()::get).toList();
    }

    @Test
    void aWinIsAStepUpAndALossAStepDownNeverBelowTheGround() {
        assertThat(steps(List.of())).containsExactly(0, 0, 0);
        assertThat(steps(climbed(beat(1, 2)))).containsExactly(1, 0, 0);
        assertThat(steps(climbed(beat(1, 2), beat(1, 3)))).containsExactly(2, 0, 0);
        assertThat(steps(climbed(beat(1, 2), beat(3, 1)))).containsExactly(0, 0, 1);
    }

    @Test
    void beatingSomebodyTwoStepsAboveYouTakesYouUpTwo() {
        // 1 stands on step 2: 3, on the ground, jumps to 2 and 1 falls to 1.
        assertThat(steps(climbed(beat(1, 2), beat(1, 3), beat(3, 1)))).containsExactly(1, 0, 2);
        // One step above is no jump.
        assertThat(steps(climbed(beat(1, 2), beat(3, 1)))).containsExactly(0, 0, 1);
        // From step 2 over step 4 is step 4, never the top.
        List<Bracket.LadderGame> games = climbed(beat(2, 3), beat(2, 3), beat(1, 3), beat(1, 3), beat(1, 3), beat(1, 3), beat(2, 1));
        assertThat(steps(games)).containsExactly(3, 4, 0);
        assertThat(Bracket.ladder(THREE, games).champion()).isNull();
    }

    @Test
    void aWinFromStepFourTakesItAll() {
        List<Bracket.LadderGame> four = climbed(beat(1, 2), beat(1, 3), beat(1, 2), beat(1, 3));
        assertThat(steps(four)).containsExactly(4, 0, 0);
        assertThat(Bracket.ladder(THREE, four).champion()).isNull();
        List<Bracket.LadderGame> five = climbed(beat(1, 2), beat(1, 3), beat(1, 2), beat(1, 3), beat(1, 2));
        assertThat(Bracket.ladder(THREE, five).champion()).isEqualTo(1);
    }

    @Test
    void theLadderGoesByWhenTheGamesWerePlayedNotByTheirPlaceInTheList() {
        List<Bracket.LadderGame> games = climbed(beat(1, 2), beat(1, 3), beat(3, 1));
        List<Bracket.LadderGame> mixed = List.of(games.get(2), games.get(0), games.get(1));
        assertThat(steps(mixed)).isEqualTo(steps(games)).containsExactly(1, 0, 2);
    }

    @Test
    void theHighestIsOnTopAndTwoWhoAreLevelAreSplitOnWinsThenTheLastWin() {
        List<Bracket.LadderGame> alone = climbed(beat(1, 2), beat(1, 3), beat(2, 3));
        assertThat(Bracket.ladderTop(Bracket.ladder(THREE, alone), THREE, alone)).containsExactly(1L);
        // All on the ground but 2 and 3, each on step 1 with one win: 3 won last.
        List<Bracket.LadderGame> level = climbed(beat(1, 2), beat(2, 3), beat(3, 1));
        assertThat(steps(level)).containsExactly(0, 1, 1);
        assertThat(Bracket.ladderTop(Bracket.ladder(THREE, level), THREE, level)).containsExactly(3L, 2L);
    }

    @Test
    void withThreePlayersTheLadderIsOverInNineteenGamesAndNearlyAlwaysAtTheTop() {
        java.util.Random random = new java.util.Random(7);
        int reached = 0;
        int runs = 2000;
        for (int run = 0; run < runs; run++) {
            List<Bracket.LadderGame> games = new java.util.ArrayList<>();
            Long champion = null;
            for (int round = 1; round <= Bracket.ladderRounds(3) && champion == null; round++) {
                for (long[] pair : Bracket.roundPairs(THREE, round)) {
                    games.add(new Bracket.LadderGame(pair[0], pair[1], pair[random.nextInt(2)], games.size() + 1));
                    Bracket.Ladder now = Bracket.ladder(THREE, games);
                    assertThat(now.steps().values()).allMatch(step -> step >= 0 && step <= Bracket.TOP);
                    champion = now.champion();
                    if (champion != null) break;
                }
            }
            assertThat(games).hasSizeLessThanOrEqualTo(18);
            if (champion != null) reached++;
            else assertThat(Bracket.ladderTop(Bracket.ladder(THREE, games), THREE, games)).hasSizeBetween(1, 2);
        }
        assertThat(reached).isGreaterThan(runs / 2);
    }

    // ------------------------------------------------------------------ Bounty (owner 2027-01-02)

    private static List<Integer> gold(List<Bracket.LadderGame> games) {
        return THREE.stream().map(Bracket.bounties(THREE, games).gold()::get).toList();
    }

    private static List<Integer> prices(List<Bracket.LadderGame> games) {
        return THREE.stream().map(Bracket.bounties(THREE, games).prices()::get).toList();
    }

    @Test
    void beatingSomebodyCollectsWhatTheyAreWorthAndALossPutsThePriceBackButKeepsTheGold() {
        assertThat(prices(List.of())).containsExactly(100, 100, 100);
        assertThat(gold(List.of())).containsExactly(0, 0, 0);
        List<Bracket.LadderGame> two = climbed(beat(1, 2), beat(1, 3));
        assertThat(prices(two)).containsExactly(300, 100, 100);
        assertThat(gold(two)).containsExactly(200, 0, 0);
        List<Bracket.LadderGame> three = climbed(beat(1, 2), beat(1, 3), beat(2, 1));
        assertThat(prices(three)).containsExactly(100, 200, 100);
        assertThat(gold(three)).containsExactly(200, 300, 0);
    }

    @Test
    void bountyGoesByWhenTheGamesWerePlayedNotByTheirPlaceInTheList() {
        List<Bracket.LadderGame> games = climbed(beat(1, 2), beat(1, 3), beat(2, 1));
        assertThat(gold(List.of(games.get(2), games.get(0), games.get(1)))).containsExactly(200, 300, 0);
    }

    @Test
    void theMostGoldWinsEvenWithFewerGamesWon() {
        // 3 won three games and 1 only two, but 1 beat them when they were worth the most.
        List<Bracket.LadderGame> games = climbed(beat(2, 1), beat(3, 2), beat(3, 1), beat(1, 2), beat(3, 2), beat(1, 3));
        assertThat(gold(games)).containsExactly(500, 100, 400);
        assertThat(Bracket.bountyTop(THREE, games)).containsExactly(1L);
    }

    @Test
    void levelOnGoldTheTwoWithTheMostWinsPlayForItThenWhoWonLast() {
        assertThat(Bracket.bountyTop(THREE, climbed(beat(1, 2), beat(3, 2)))).containsExactly(3L, 1L);
    }

    @Test
    void whoTakesItWithTheLastGameOfBounty() {
        // 1 has 200 and is worth 300: 2, with nothing, goes past them by beating them.
        List<Bracket.LadderGame> games = climbed(beat(1, 2), beat(1, 3));
        assertThat(Bracket.bountyWinsWith(THREE, games, 1, 2)).containsExactly(1L, 2L);
        // 2 and 3 play each other for 100: 1 stays ahead whoever wins.
        assertThat(Bracket.bountyWinsWith(THREE, games, 2, 3)).isEmpty();
    }

    @Test
    void howLongBountyGoesDependsOnHowManyPlay() {
        assertThat(Bracket.bountyRounds(2)).isEqualTo(9);
        assertThat(Bracket.bountyRounds(3)).isEqualTo(5);
        assertThat(Bracket.bountyRounds(4)).isEqualTo(3);
        assertThat(Bracket.bountyRounds(5)).isEqualTo(2);
        assertThat(Bracket.bountyRounds(8)).isEqualTo(2);
    }
}
