package com.abdaalrana.arena.tournaments;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * The pure parts of the formats (PLAN.md 3.9): pairings, how many times through, and standings with
 * their tie-breaks. No database, so it is unit-tested directly.
 */
public final class Bracket {

    public static final String ROUND_ROBIN = "round_robin";
    public static final String CLIMB = "climb";
    /** The MLBB World Championship's knockout scaled down (user decision 2026-12-17): out after two series lost. */
    public static final String DOUBLE_ELIM = "double_elim";
    /** Lucky Lives (Rauf's format, owner 2026-12-30): lives are dealt, every death costs one, the last player in wins (or the most lives after LIVES_ROUNDS). */
    public static final String LUCKY_LIVES = "lucky_lives";
    /** King of the Hill (owner 2027-01-01): the king takes on the line, one game at a time; three wins as king take the title. */
    public static final String KING_OF_THE_HILL = "king_of_the_hill";
    public static final List<String> FORMATS = List.of(ROUND_ROBIN, CLIMB, DOUBLE_ELIM, LUCKY_LIVES, KING_OF_THE_HILL);
    /** A Challenge card's one-off best of 3 for a held title (phase 5): never drawn, so not in FORMATS. */
    public static final String CHALLENGE = "challenge";

    /** How many players reach the ladder at most. */
    static final int LADDER_SIZE = 4;

    private Bracket() {
    }

    /** One decided game in a stage: who played, who won, each side's score (MLBB: kills), and when (later is higher). */
    public record Result(long player1, long player2, long winner, int score1, int score2, long when) {

        public Result(long player1, long player2, long winner) {
            this(player1, player2, winner, 0, 0, 0);
        }

        boolean has(long player) {
            return player1 == player || player2 == player;
        }

        int score(long player) {
            return player1 == player ? score1 : score2;
        }

        /** This player's score minus the other's. */
        int margin(long player) {
            return player1 == player ? score1 - score2 : score2 - score1;
        }
    }

    // ------------------------------------------------------------------ King of the Hill

    /** Wins as king that take the title (owner 2027-01-01), all of a player's added up: losing the hill keeps them. */
    static final int HILL_WINS = 3;

    /** A played game on the hill. */
    public record HillGame(long king, long challenger, long winner) {
    }

    /** The hill as its games leave it. line: who is next, first to last. wins: each player's wins as king. champion: null while it is on. */
    public record Hill(long king, List<Long> line, Map<Long, Integer> wins, Long champion) {
    }

    /**
     * Who is king, the line and everyone's wins as king. order: how the players finished the stage before it,
     * the first king first; the others line up behind in that order. games: the hill's played games, oldest
     * first. The winner has the hill and the loser goes to the back of the line. Only a game won as king
     * counts: taking the hill doesn't.
     */
    static Hill hill(List<Long> order, List<HillGame> games) {
        long king = order.get(0);
        List<Long> line = new ArrayList<>(order.subList(1, order.size()));
        Map<Long, Integer> wins = new HashMap<>();
        order.forEach(p -> wins.put(p, 0));
        for (HillGame g : games) {
            king = g.winner();
            long loser = g.winner() == g.king() ? g.challenger() : g.king();
            line.remove((Long) king);
            line.remove((Long) loser);
            line.add(loser);
            if (g.winner() == g.king() && wins.merge(king, 1, Integer::sum) >= HILL_WINS) return new Hill(king, line, wins, king);
        }
        return new Hill(king, line, wins, null);
    }

    /**
     * The order the players came to the hill in. Once it has been played on it stays as it was, even if a
     * kill count of the stage before is fixed later: first those who have played on it, in the order they
     * came up, then the others as the table has them.
     */
    static List<Long> hillOrder(List<Long> table, List<HillGame> games) {
        java.util.LinkedHashSet<Long> order = new java.util.LinkedHashSet<>();
        for (HillGame g : games) {
            order.add(g.king());
            order.add(g.challenger());
        }
        order.addAll(table);
        return List.copyOf(order);
    }

    // ------------------------------------------------------------------ Lucky Lives

    /**
     * Lives are dealt by three fair dice (owner 2026-12-30: "pure random"). Everyone starts at 10 and each
     * die moves it (owner 2027-01-01, in place of faces worth 3 and 4, where 10 and 11 came up three times in
     * four): of its six faces two are skulls, one life fewer; two are zeros; two are swords, one life more.
     * Three skulls are punished with one life fewer again, 6, the least there is; three swords is the lucky
     * roll, which adds one more: 14. Three zeros are just 10.
     */
    static final int LIVES_START = 10;
    static final int LIVES_DUD = 6;
    static final int LIVES_LUCKY = 14;
    static final int DIE_FACES = 6;

    /** From this round of Lucky Lives a loss costs at least two lives (owner 2027-01-02), so careful games don't drag it on. */
    static final int LIVES_HARD_ROUND = 4;
    /** The last round of Lucky Lives (owner 2027-01-02): after it the most lives left wins. */
    static final int LIVES_ROUNDS = 5;

    /** The least a loss costs in this round. */
    private static int leastLost(int round) {
        return round >= LIVES_HARD_ROUND ? 2 : 1;
    }

    /** What three dice showing these faces (0 to 5 each: skull, skull, 0, 0, swords, swords) come to in lives. */
    static int livesOf(int a, int b, int c) {
        if (a < 2 && b < 2 && c < 2) return LIVES_DUD;
        if (a > 3 && b > 3 && c > 3) return LIVES_LUCKY;
        return LIVES_START + worth(a) + worth(b) + worth(c);
    }

    private static int worth(int face) {
        return face < 2 ? -1 : face < 4 ? 0 : 1;
    }

    /** One game that was played: its round, who, who won it (as recorded, never read off the kills), each side's kills, and when (later is higher). */
    public record LivesGame(int round, long player1, long player2, long winner, int kills1, int kills2, long when) {
    }

    /** A player's lives: dealt, left, and the round they went out in (null while they're in). */
    public record Lives(long player, int dealt, int left, Integer outInRound) {
        public boolean in() {
            return left > 0;
        }
    }

    /**
     * Who plays in a round of Lucky Lives (owner 2027-01-01, in place of one game a round with somebody
     * sitting out): everyone still in against everyone else still in, one game each. Each round starts with
     * another pair, so nobody has the same seat every time.
     */
    static List<long[]> livesPairs(List<Long> in, int round) {
        List<long[]> out = pairs(in);
        Collections.rotate(out, -(round - 1));
        return out;
    }

    /**
     * Everyone's lives after the games played, in the order they were played (owner 2027-01-01). A game is
     * always played to its end and counted after it: every death costs a life, the winner's too. You only go
     * out by losing a game: whoever wins keeps at least one life, so two players can never run out together.
     * Losing without a single death costs one life all the same, and from round 4 a loss costs at least two
     * (more deaths cost what they are; the winner still pays only for their own). players in the order they joined; a player
     * with nothing dealt has none.
     */
    public static List<Lives> lives(List<Long> players, Map<Long, Integer> dealt, List<LivesGame> games) {
        Map<Long, Integer> left = new HashMap<>();
        Map<Long, Integer> out = new HashMap<>();
        for (Long p : players) left.put(p, dealt.getOrDefault(p, 0));
        List<LivesGame> inOrder = new ArrayList<>(games);
        inOrder.sort(Comparator.comparingLong(LivesGame::when));
        for (LivesGame g : inOrder) {
            boolean firstWon = g.winner() == g.player1();
            long loser = firstWon ? g.player2() : g.player1();
            int onWinner = firstWon ? g.kills2() : g.kills1();
            int onLoser = firstWon ? g.kills1() : g.kills2();
            int winnerHad = left.getOrDefault(g.winner(), 0);
            // Somebody already out stays out (a result fixed later can put them out before a game they went on to win).
            if (winnerHad > 0) left.put(g.winner(), Math.max(1, winnerHad - onWinner));
            int loserHad = left.getOrDefault(loser, 0);
            left.put(loser, Math.max(0, loserHad - Math.max(leastLost(g.round()), onLoser)));
            if (loserHad > 0 && left.get(loser) == 0) out.put(loser, g.round());
        }
        List<Lives> table = new ArrayList<>();
        for (Long p : players) table.add(new Lives(p, dealt.getOrDefault(p, 0), left.get(p), out.get(p)));
        return table;
    }

    /**
     * Who is on top once the last round is played: the one with the most lives left, or, level on lives, the
     * two who play one game for the title: of those level the ones with the most kills, then who won last.
     */
    static List<Long> livesTop(List<Lives> table, List<LivesGame> games) {
        int most = table.stream().mapToInt(Lives::left).max().orElseThrow();
        List<Long> level = new ArrayList<>(table.stream().filter(l -> l.left() == most).map(Lives::player).toList());
        Map<Long, Integer> kills = new HashMap<>();
        Map<Long, Long> won = new HashMap<>();
        for (LivesGame g : games) {
            kills.merge(g.player1(), g.kills1(), Integer::sum);
            kills.merge(g.player2(), g.kills2(), Integer::sum);
            won.merge(g.winner(), g.when(), Math::max);
        }
        level.sort(Comparator.<Long>comparingInt(p -> kills.getOrDefault(p, 0)).reversed()
                .thenComparing(Comparator.<Long>comparingLong(p -> won.getOrDefault(p, 0L)).reversed()));
        return List.copyOf(level.subList(0, Math.min(2, level.size())));
    }

    /** Times through for a round-robin tournament: 3 with 3 players, twice with 4, once with 5+. */
    static int roundRobinPasses(int players) {
        return players <= 3 ? 3 : players == 4 ? 2 : 1;
    }

    /** Times through for The Climb's qualifier: twice with 3 players, once with 4+ (none with 2). */
    static int qualifierPasses(int players) {
        return players <= 2 ? 0 : players == 3 ? 2 : 1;
    }

    /** Best of 3 for the Climb's rungs and the double elimination's brackets; best of 5 for a final (user decision 2026-12-17). */
    static final int BRACKET_WINS = 2;
    static final int FINAL_WINS = 3;

    /** How many seeds climb the ladder: the top three or four (two with two players). */
    static int ladderSize(int players) {
        return Math.min(LADDER_SIZE, players);
    }

    /**
     * Every pair once, in list order. Who is first goes round the list like a circle (as the wheel
     * does), so everyone is player 1 in their share: 3 players → [a,b], [c,a], [b,c].
     */
    static List<long[]> pairs(List<Long> players) {
        int n = players.size();
        List<long[]> out = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            for (int j = i + 1; j < n; j++) {
                out.add(j - i > n / 2.0 ? new long[] {players.get(j), players.get(i)} : new long[] {players.get(i), players.get(j)});
            }
        }
        return out;
    }

    /**
     * A player's place in a table: wins, then head-to-head wins against the others on the same wins,
     * then the score margin in their games against those still level, then over the whole stage, then
     * everything they scored, then who beat one of those still level last.
     */
    record Standing(long player, int wins, int headToHead, int tiedMargin, int margin, int scored, long lastWin, int entryIndex) {
    }

    /**
     * The table for a stage: most wins first; players on the same wins are ordered by their wins
     * against each other, then by kills: the margin in the games between those still level (1-1 over two
     * games is settled like a two-leg tie), then the margin over the stage, then all kills scored. If even
     * that is level, the last of them to beat another goes first: everyone in a stage has met, and a game
     * has one winner, so this always separates them (user decision 2026-12-16: never by who joined first).
     */
    static List<Standing> standings(List<Long> players, List<Result> results) {
        Map<Long, Integer> wins = new HashMap<>();
        for (Long p : players) wins.put(p, 0);
        for (Result r : results) wins.merge(r.winner(), 1, Integer::sum);
        Map<Long, Integer> headToHead = new HashMap<>();
        for (int i = 0; i < players.size(); i++) {
            long p = players.get(i);
            int w = wins.getOrDefault(p, 0);
            int h2h = 0;
            for (Result r : results) {
                if (r.winner() != p) continue;
                long other = r.player1() == p ? r.player2() : r.player1();
                if (wins.getOrDefault(other, -1) == w) h2h++;
            }
            headToHead.put(p, h2h);
        }
        List<Standing> table = new ArrayList<>();
        for (int i = 0; i < players.size(); i++) {
            long p = players.get(i);
            int tiedMargin = 0;
            int margin = 0;
            int scored = 0;
            long lastWin = 0;
            for (Result r : results) {
                if (!r.has(p)) continue;
                long other = r.player1() == p ? r.player2() : r.player1();
                margin += r.margin(p);
                scored += r.score(p);
                if (!wins.get(p).equals(wins.get(other)) || !headToHead.get(p).equals(headToHead.get(other))) continue;
                tiedMargin += r.margin(p);
                if (r.winner() == p) lastWin = Math.max(lastWin, r.when());
            }
            table.add(new Standing(p, wins.get(p), headToHead.get(p), tiedMargin, margin, scored, lastWin, i));
        }
        table.sort(Comparator.comparingInt(Standing::wins).reversed()
                .thenComparing(Comparator.comparingInt(Standing::headToHead).reversed())
                .thenComparing(Comparator.comparingInt(Standing::tiedMargin).reversed())
                .thenComparing(Comparator.comparingInt(Standing::margin).reversed())
                .thenComparing(Comparator.comparingInt(Standing::scored).reversed())
                .thenComparing(Comparator.comparingLong(Standing::lastWin).reversed())
                .thenComparingInt(Standing::entryIndex));
        return table;
    }

    /** Whether the top two of a table are level on wins and head-to-head (a decider is needed, whatever the kills say). */
    static boolean topTwoTied(List<Standing> table) {
        if (table.size() < 2) return false;
        Standing a = table.get(0);
        Standing b = table.get(1);
        return a.wins() == b.wins() && a.headToHead() == b.headToHead();
    }
}
