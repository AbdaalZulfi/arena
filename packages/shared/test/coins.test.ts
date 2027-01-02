import { describe, expect, it } from "vitest";
import { bestInRoles, gameNights, type StatsMatch } from "../src";

let no = 0;
const m = (p1: number, p2: number, winner: number, role: string | null = "Mage"): StatsMatch => ({
  matchNo: ++no, role, player1Id: p1, character1Id: null, player2Id: p2, character2Id: null, winnerId: winner, score1: 0, score2: 3,
});

describe("game nights", () => {
  it("puts the latest night first and keeps each night in order", () => {
    const [a, b, c] = [m(1, 2, 1), m(1, 2, 2), m(1, 2, 1)];
    const day = new Map([[a!.matchNo, "mon"], [b!.matchNo, "mon"], [c!.matchNo, "tue"]]);
    const nights = gameNights([c!, b!, a!], (x) => day.get(x.matchNo)!);
    expect(nights.map((n) => n.key)).toEqual(["tue", "mon"]);
    expect(nights[1]!.matches).toEqual([a, b]);
  });

  it("is empty before the first match", () => {
    expect(gameNights([], () => "x")).toEqual([]);
  });
});

describe("the best in each role", () => {
  it("doesn't let one lucky win beat a real record", () => {
    // 1 wins three of four; 3 has played once and won.
    const ms = [m(1, 2, 1), m(1, 2, 1), m(1, 2, 1), m(1, 2, 2), m(3, 2, 3)];
    expect(bestInRoles(ms, [1, 2, 3], ["Mage"])).toEqual([{ role: "Mage", userIds: [1], wins: 3, played: 4 }]);
  });

  it("names everyone who is exactly level, and nobody in a role without a win", () => {
    const ms = [m(1, 2, 1), m(1, 2, 2), m(1, 2, 1, null)];
    expect(bestInRoles(ms, [1, 2], ["Mage", "Tank"])).toEqual([
      { role: "Mage", userIds: [1, 2], wins: 1, played: 2 },
      { role: "Tank", userIds: [], wins: 0, played: 0 },
    ]);
  });

  it("gives level rates to whoever won more", () => {
    const ms = [m(1, 9, 1), m(1, 9, 1), m(2, 9, 2)];
    expect(bestInRoles(ms, [2, 1], ["Mage"])[0]).toMatchObject({ userIds: [1], wins: 2 });
  });
});
