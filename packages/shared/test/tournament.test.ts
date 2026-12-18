import { describe, expect, it } from "vitest";
import { tournamentStory, type StoryMatch, type StorySeries } from "../src";

const A = 1, B = 2, C = 3;
let no = 0;
const game = (id: number, p1: number, p2: number, winner: number, h1: number, h2: number, k1 = 5, k2 = 5): StoryMatch => ({
  id, matchNo: ++no, role: null, player1Id: p1, character1Id: h1, player2Id: p2, character2Id: h2, winnerId: winner, score1: k1, score2: k2,
});
const series = (id: number, stage: string, p1: number, p2: number, winner: number | null, ids: number[], wins: [number, number]): StorySeries => ({
  id, stage, player1Id: p1, player2Id: p2, winnerId: winner, wins1: wins[0], wins2: wins[1], matchIds: ids,
});

describe("tournamentStory", () => {
  // The Climb: C beats B on rung 1, then A (1–0 up at the top) beats C 3–1 in the final.
  const matches = [
    game(10, B, C, C, 20, 30, 4, 9),
    game(11, B, C, B, 21, 30, 8, 2),
    game(12, B, C, C, 20, 31, 7, 8),
    game(13, A, C, C, 40, 30, 3, 9),
    game(14, A, C, A, 41, 30, 9, 9),
    game(15, A, C, A, 41, 32, 12, 1),
  ];
  const t = {
    championUserId: A,
    series: [
      series(2, "climb", A, C, A, [13, 14, 15], [3, 1]),
      series(1, "climb", B, C, C, [10, 11, 12], [1, 2]),
    ],
  };

  it("finds the final the champion won it in, game by game", () => {
    const s = tournamentStory(t, matches, A);
    expect(s.final?.series.id).toBe(2);
    expect(s.final?.games.map((g) => g.id)).toEqual([13, 14, 15]);
  });

  it("walks your road in the order it was played", () => {
    const s = tournamentStory(t, matches, C);
    expect(s.road).toEqual([
      { seriesId: 1, stage: "climb", opponentId: B, won: true, wins: 2, losses: 1 },
      { seriesId: 2, stage: "climb", opponentId: A, won: false, wins: 1, losses: 3 },
    ]);
  });

  it("names the hero with the most wins, fewer games breaking a tie", () => {
    expect(tournamentStory(t, matches, C).carry).toEqual({ characterId: 30, picks: 4, wins: 2 });
    expect(tournamentStory(t, matches, A).carry).toEqual({ characterId: 41, picks: 2, wins: 2 });
  });

  it("picks the closest loss as the one that got away, by the stored winner, not the kills", () => {
    // C lost game 14 level on kills (9–9) and game 15 by 11: 14 is the one.
    expect(tournamentStory(t, matches, C).gotAway).toMatchObject({ matchId: 14, opponentId: A, kills: 9, theirKills: 9, hero: 30, theirHero: 41 });
    expect(tournamentStory(t, matches, A).gotAway?.matchId).toBe(13);
  });

  it("keeps the order played when match numbers start again in a new season", () => {
    // The season closed before the final: its games are 1 and 2 of the new season.
    const early = game(20, A, B, A, 40, 20);
    const late = [{ ...game(21, A, B, A, 40, 20), matchNo: 1 }, { ...game(22, A, B, A, 40, 20), matchNo: 2 }];
    const s = tournamentStory(
      { championUserId: A, series: [series(7, "climb", A, B, A, [21, 22], [2, 0]), series(6, "qualifier", A, B, A, [20], [1, 0])] },
      [early, ...late],
      A,
    );
    expect(s.road.map((r) => r.seriesId)).toEqual([6, 7]);
    expect(s.final?.games.map((g) => g.id)).toEqual([21, 22]);
  });

  it("has no final for a table, and nothing for someone who didn't play", () => {
    const table = { championUserId: A, series: [series(5, "round_robin", A, B, A, [13], [1, 0])] };
    expect(tournamentStory(table, matches, A).final).toBeNull();
    const s = tournamentStory(t, matches, 9);
    expect(s).toMatchObject({ road: [], carry: null, gotAway: null });
  });
});
