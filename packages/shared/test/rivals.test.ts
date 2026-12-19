import { describe, expect, it } from "vitest";
import { recordBook, rivalries, rivalry, standings, winsToMoveUp, type StatsMatch } from "../src";
import { ABDAAL, ARSALAN, PLAYERS, RAUF, seasonOne } from "./fixtures/seed";

const NAMES: Record<number, string> = { [ABDAAL]: "Abdaal", [RAUF]: "Rauf", [ARSALAN]: "Arsalan" };
const nameOf = (id: number) => NAMES[id] ?? "?";
function m(matchNo: number, p1: number, p2: number, winner: number, s1 = 1, s2 = 0, role: string | null = "Fighter"): StatsMatch {
  return { matchNo, role, player1Id: p1, character1Id: matchNo * 10 + 1, player2Id: p2, character2Id: matchNo * 10 + 2, winnerId: winner, score1: s1, score2: s2 };
}

describe("wins to move up (PLAN.md 3.8)", () => {
  it("follows the standings order on the reference season", () => {
    const rows = standings(seasonOne, PLAYERS).map((r) => r.userId);
    expect(rows).toEqual([RAUF, ARSALAN, ABDAAL]);
    // 14 + 8 = 22 wins passes Rauf's 21; at 7 they'd tie on wins and Rauf's win % is better.
    expect(winsToMoveUp(seasonOne, ARSALAN, RAUF)).toBe(8);
    // 11 + 3 = 14 ties Arsalan on wins, and 14/34 beats 14/35.
    expect(winsToMoveUp(seasonOne, ABDAAL, ARSALAN)).toBe(3);
  });

  it("is 0 when already above, and counts both sides' matches", () => {
    const ms = [m(1, 1, 2, 1), m(2, 1, 2, 1), m(3, 2, 3, 2)];
    expect(winsToMoveUp(ms, 1, 2)).toBe(0);
    // Player 2 is 1-2 and player 1 is 2-0. One win over them ties on wins (2-2 against 2-1), and 2-1 has the better rate; two wins pass.
    expect(winsToMoveUp(ms, 2, 1)).toBe(2);
  });

  it("works for someone who hasn't played", () => {
    // 1-0 at 100% passes 1-1.
    expect(winsToMoveUp([m(1, 1, 2, 1)], 3, 1)).toBe(1);
  });
});

describe("a rivalry", () => {
  it("puts the one ahead first and leans the roles", () => {
    const [top] = rivalries(seasonOne, PLAYERS, nameOf).filter((r) => r.aId === ARSALAN && r.bId === ABDAAL);
    expect(top).toMatchObject({ aWins: 9, bWins: 8, aKills: 22, bKills: 29, close: { aWins: 3, bWins: 0 } });
    expect(top!.roles.map((r) => r.role)).toEqual(["Tank", "Support", "Fighter", "Marksman", "Assassin", "Mage"]);
    expect(top!.line).toBe("Arsalan wins the close ones");
    expect(top!.say).toBe("Abdaal has more kills, 29 to 22");
  });

  it("orders pairs by matches played", () => {
    expect(rivalries(seasonOne, PLAYERS, nameOf).map((r) => [r.aId, r.bId, r.matches.length])).toEqual([
      [ARSALAN, ABDAAL, 17],
      [RAUF, ARSALAN, 15],
      [RAUF, ABDAAL, 14],
    ]);
  });

  it("names a role someone has never won, first", () => {
    const ms = [m(1, 1, 2, 1, 2, 0, "Mage"), m(2, 2, 1, 1, 0, 3, "Mage"), m(3, 1, 2, 1, 2, 1, "Mage"), m(4, 1, 2, 2, 0, 1, "Tank")];
    expect(rivalry(ms, 1, 2, (id) => `P${id}`).line).toBe("P2 is 0–3 on Mage");
  });

  it("says how many played when nothing stands out", () => {
    expect(rivalry([m(1, 1, 2, 1)], 1, 2, (id) => `P${id}`).line).toBe("1 played");
  });

  it("keeps the last matches oldest first, from A's side", () => {
    const r = rivalry([m(2, 2, 1, 2, 3, 1), m(1, 1, 2, 1, 2, 0)], 1, 2, nameOf);
    expect(r.matches.map((x) => [x.matchNo, x.aKills, x.bKills, x.aWon, x.aHero])).toEqual([
      [1, 2, 0, true, 11],
      [2, 1, 3, false, 22],
    ]);
  });
});

describe("the record book", () => {
  it("holds the reference season's records", () => {
    expect(recordBook(seasonOne, PLAYERS)).toEqual([
      { key: "streak", count: 11, value: "11", what: "wins in a row", holders: [RAUF] },
      { key: "flawless", count: 16, value: "16", what: "wins without dying", holders: [RAUF] },
      { key: "clutch", count: 4, value: "4–2", what: "when one kill decides it", holders: [RAUF, ARSALAN] },
      { key: "losing", count: 7, value: "7", what: "losses in a row", holders: [ABDAAL, ARSALAN] },
    ]);
  });

  it("needs five one-kill matches for the close record and leaves out what nobody has", () => {
    const ms = [m(1, 1, 2, 1, 1, 0), m(2, 1, 2, 1, 2, 1)];
    expect(recordBook(ms, [1, 2])).toEqual([
      { key: "streak", count: 2, value: "2", what: "wins in a row", holders: [1] },
      { key: "flawless", count: 1, value: "1", what: "win without dying", holders: [1] },
      { key: "losing", count: 2, value: "2", what: "losses in a row", holders: [2] },
    ]);
    expect(recordBook([], [1, 2])).toEqual([]);
  });
});
