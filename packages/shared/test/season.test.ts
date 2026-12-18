import { describe, expect, it } from "vitest";
import { seasonStory, type StatsMatch } from "../src";
import { ABDAAL, RAUF, heroId, heroNames, seasonOne } from "./fixtures/seed";

const names = new Map([
  [1, "Aldous"],
  [2, "Brody"],
  [3, "Chou"],
]);
let no = 0;
const play = (hero: number, won: boolean, other = 9, role: string | null = "Mage"): StatsMatch => ({
  matchNo: ++no, role, player1Id: 7, character1Id: hero, player2Id: other, character2Id: null, winnerId: won ? 7 : other, score1: 1, score2: 1,
});

describe("seasonStory", () => {
  it("tells Season 1 the way it was", () => {
    const abdaal = seasonStory(seasonOne, ABDAAL, heroNames);
    expect([abdaal.line.wins, abdaal.line.losses]).toEqual([11, 20]);
    expect(abdaal.results).toHaveLength(31);
    expect(abdaal.rival).toEqual({ userId: RAUF, wins: 3, losses: 11 });
    expect(abdaal.main?.characterId).toBe(heroId("Lesley"));
    expect(abdaal.drop?.characterId).toBe(heroId("Lesley"));
    expect(abdaal.best).toMatchObject({ characterId: heroId("Chang'e"), picks: 2, wins: 2 });
    const rauf = seasonStory(seasonOne, RAUF, heroNames);
    expect(rauf.bestStreak).toBe(11);
    expect(rauf.main).toMatchObject({ characterId: heroId("Esmeralda"), picks: 3, wins: 3 });
  });

  it("names the hero that carried you: most wins, fewer matches breaking a tie", () => {
    const s = seasonStory([play(1, true), play(1, false), play(1, false), play(1, false), play(2, true), play(3, true), play(3, true), play(3, false)], 7, names);
    expect(s.main?.characterId).toBe(1);
    expect(s.carry).toEqual({ characterId: 3, picks: 3, wins: 2 });
    expect(seasonStory([play(1, true), play(2, true), play(2, false)], 7, names).carry?.characterId).toBe(1);
    expect(seasonStory([play(1, false)], 7, names).carry).toBeNull();
  });

  it("never says to drop a hero that wins at least half", () => {
    const s = seasonStory([play(1, true), play(1, false), play(2, true)], 7, names);
    expect(s.drop).toBeNull();
    expect(s.best).toBeNull(); // half isn't a best
  });

  it("falls back to a hero that only ever lost", () => {
    expect(seasonStory([play(1, true), play(3, false)], 7, names).drop).toMatchObject({ characterId: 3, picks: 1, wins: 0 });
  });

  it("is empty for someone who didn't play", () => {
    const s = seasonStory([play(1, true)], 4, names);
    expect(s).toMatchObject({ main: null, best: null, drop: null, rival: null, role: null, results: [], bestStreak: 0 });
  });
});
