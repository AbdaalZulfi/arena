import { describe, expect, it } from "vitest";
import {
  bestRole,
  currentStreak,
  form,
  formatKd,
  formatWinPct,
  headToHead,
  headToHeadPairs,
  hotStreak,
  leader,
  mostPickedHeroes,
  mostPlayedRole,
  playerLine,
  seasonBestStreak,
  seasonRace,
  signatureHero,
  standings,
  totalKills,
  winRateByRole,
  type StatsMatch,
} from "../src";
import { ABDAAL, ARSALAN, PLAYERS, RAUF, heroId, heroNames, seasonOne } from "./fixtures/seed";

/** Build a match quickly for the edge-case tests. */
function m(matchNo: number, p1: number, p2: number, winner: number, s1 = 0, s2 = 0, role: string | null = "Fighter"): StatsMatch {
  return { matchNo, role, person1Id: p1, character1Id: null, person2Id: p2, character2Id: null, winnerId: winner, score1: s1, score2: s2 };
}

describe("reference season (PLAN.md 3.8, 46 matches)", () => {
  it("standings match the reference table, in standings order", () => {
    const rows = standings(seasonOne, PLAYERS).map((r) => ({
      personId: r.personId,
      played: r.played,
      wins: r.wins,
      losses: r.losses,
      winPct: formatWinPct(r.wins, r.played),
      kills: r.kills,
      deaths: r.deaths,
      kd: formatKd(r.kills, r.deaths),
    }));
    expect(rows).toEqual([
      { personId: RAUF, played: 29, wins: 21, losses: 8, winPct: "72.4%", kills: 54, deaths: 26, kd: "2.08" },
      { personId: ARSALAN, played: 32, wins: 14, losses: 18, winPct: "43.8%", kills: 38, deaths: 53, kd: "0.72" },
      { personId: ABDAAL, played: 31, wins: 11, losses: 20, winPct: "35.5%", kills: 39, deaths: 52, kd: "0.75" },
    ]);
  });

  it("leader is Rauf", () => {
    expect(leader(standings(seasonOne, PLAYERS))?.personId).toBe(RAUF);
  });

  it("head to head per pair", () => {
    expect(headToHead(seasonOne, RAUF, ABDAAL)).toEqual({ aWins: 11, bWins: 3, played: 14 });
    expect(headToHead(seasonOne, ARSALAN, ABDAAL)).toEqual({ aWins: 9, bWins: 8, played: 17 });
    expect(headToHead(seasonOne, RAUF, ARSALAN)).toEqual({ aWins: 10, bWins: 5, played: 15 });
  });

  it("head to head rows cover every pair in league order", () => {
    expect(headToHeadPairs(seasonOne, PLAYERS)).toEqual([
      { aId: ABDAAL, bId: RAUF, aWins: 3, bWins: 11, played: 14 },
      { aId: ABDAAL, bId: ARSALAN, aWins: 8, bWins: 9, played: 17 },
      { aId: RAUF, bId: ARSALAN, aWins: 10, bWins: 5, played: 15 },
    ]);
  });

  it("most picked heroes: top 8 by picks, ties alphabetical, wins per side", () => {
    expect(mostPickedHeroes(seasonOne, heroNames).map((h) => [heroNames.get(h.characterId), h.picks, h.wins])).toEqual([
      ["Brody", 7, 4],
      ["Julian", 4, 3],
      ["Selena", 4, 3],
      ["Clint", 3, 1],
      ["Esmeralda", 3, 3],
      ["Granger", 3, 0],
      ["Hanabi", 3, 2],
      ["Lesley", 3, 1],
    ]);
  });

  it("most played role is Marksman (16)", () => {
    expect(mostPlayedRole(seasonOne)).toEqual({ role: "Marksman", count: 16 });
  });

  it("total kills across both sides", () => {
    expect(totalKills(seasonOne)).toBe(131);
  });

  it("current streaks and the hot streak headline", () => {
    expect(PLAYERS.map((p) => currentStreak(seasonOne, p))).toEqual([2, 0, 3]);
    expect(hotStreak(seasonOne, PLAYERS)).toEqual({ personId: ARSALAN, count: 3 });
  });

  it("season-best streak is Rauf with 11", () => {
    expect(seasonBestStreak(seasonOne, PLAYERS)).toEqual({ personId: RAUF, count: 11 });
  });

  it("form: last 10, oldest first", () => {
    expect(form(seasonOne, ABDAAL).join("")).toBe("LLLLWWLLWW");
    expect(form(seasonOne, RAUF).join("")).toBe("WLWLWLLWLL");
    expect(form(seasonOne, ARSALAN).join("")).toBe("WLWLWLLWWW");
    expect(form(seasonOne, ARSALAN, 5).join("")).toBe("LLWWW");
  });

  it("win rate by role with match counts", () => {
    const abdaal = winRateByRole(seasonOne, ABDAAL);
    expect(abdaal.get("Mage")).toEqual({ played: 9, wins: 6 });
    expect(abdaal.get("Tank")).toEqual({ played: 3, wins: 0 });
    expect(winRateByRole(seasonOne, ARSALAN).get("Marksman")).toEqual({ played: 13, wins: 5 });
  });

  it("best role needs at least 2 matches", () => {
    expect(bestRole(seasonOne, ABDAAL)).toBe("Mage"); // 6/9
    expect(bestRole(seasonOne, RAUF)).toBe("Tank"); // 2/2; Support 1/1 doesn't qualify
    expect(bestRole(seasonOne, ARSALAN)).toBe("Assassin"); // 3/4; Tank and Support 1/1 don't qualify
  });

  it("signature hero is the player's most picked", () => {
    expect(signatureHero(seasonOne, ABDAAL, heroNames)).toEqual({ characterId: heroId("Lesley"), picks: 3 });
    expect(signatureHero(seasonOne, RAUF, heroNames)).toEqual({ characterId: heroId("Esmeralda"), picks: 3 });
    expect(signatureHero(seasonOne, ARSALAN, heroNames)).toEqual({ characterId: heroId("Brody"), picks: 5 });
  });

  it("season race: cumulative wins after match 0..N", () => {
    const race = seasonRace(seasonOne, PLAYERS);
    expect(race.map((r) => r.personId)).toEqual(PLAYERS);
    for (const r of race) expect(r.points).toHaveLength(47);
    expect(race.map((r) => [r.points[0], r.points[10], r.points[46]])).toEqual([
      [0, 1, 11],
      [0, 8, 21],
      [0, 1, 14],
    ]);
  });

  it("does not depend on the order matches arrive in", () => {
    const shuffled = [...seasonOne].reverse();
    expect(standings(shuffled, PLAYERS)).toEqual(standings(seasonOne, PLAYERS));
    expect(form(shuffled, ARSALAN)).toEqual(form(seasonOne, ARSALAN));
    expect(seasonRace(shuffled, PLAYERS)).toEqual(seasonRace(seasonOne, PLAYERS));
  });
});

describe("the winner is recorded, never derived from kills", () => {
  const draws = seasonOne.filter((x) => [22, 30, 31].includes(x.matchNo));

  it("uses the stored winner on kill draws (matches 22, 30, 31)", () => {
    expect(draws.map((x) => [x.score1, x.score2])).toEqual([[1, 1], [0, 0], [2, 2]]);
    const rows = standings(draws, PLAYERS);
    expect(rows.find((r) => r.personId === RAUF)?.wins).toBe(1); // match 22, 1-1
    expect(rows.find((r) => r.personId === ARSALAN)?.wins).toBe(2); // 30 (0-0) and 31 (2-2)
    expect(rows.find((r) => r.personId === ABDAAL)?.wins).toBe(0);
  });

  it("credits the stored winner even when they had fewer kills", () => {
    const row = playerLine([m(1, ABDAAL, RAUF, ABDAAL, 0, 3)], ABDAAL);
    expect(row.wins).toBe(1);
    expect(row.kills).toBe(0);
    expect(row.deaths).toBe(3);
  });
});

describe("edge cases", () => {
  it("a player with no matches: zero line, '–' win %, not the leader", () => {
    const rows = standings([], PLAYERS);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.played === 0)).toBe(true);
    expect(formatWinPct(0, 0)).toBe("–");
    expect(leader(rows)).toBeNull();
  });

  it("K/D shows kills when deaths are 0", () => {
    expect(formatKd(4, 0)).toBe("4");
    expect(formatKd(0, 0)).toBe("0");
    expect(formatKd(3, 2)).toBe("1.50");
  });

  it("win % rounds to one decimal", () => {
    expect(formatWinPct(2, 3)).toBe("66.7%");
    expect(formatWinPct(1, 1)).toBe("100.0%");
    expect(formatWinPct(0, 4)).toBe("0.0%");
  });

  it("standings ties: equal wins sort by win %", () => {
    const rows = standings(
      [m(1, RAUF, ABDAAL, RAUF), m(2, RAUF, ARSALAN, ARSALAN), m(3, ARSALAN, ABDAAL, ARSALAN), m(4, ABDAAL, RAUF, ABDAAL)],
      PLAYERS,
    );
    // Arsalan 2/2, then Rauf 1/3 and Abdaal 1/3 (equal: keep league order)
    expect(rows.map((r) => r.personId)).toEqual([ARSALAN, ABDAAL, RAUF]);
  });

  it("hot streak is hidden when nobody is on a streak", () => {
    expect(hotStreak([m(1, RAUF, ABDAAL, RAUF), m(2, RAUF, ABDAAL, ABDAAL)], [RAUF])).toBeNull();
    expect(hotStreak([], PLAYERS)).toBeNull();
  });

  it("hot streak ties go to the more recent last win", () => {
    const ms = [m(1, RAUF, ARSALAN, RAUF), m(2, ABDAAL, ARSALAN, ABDAAL)];
    expect(hotStreak(ms, PLAYERS)).toEqual({ personId: ABDAAL, count: 1 });
  });

  it("season-best streak can be one that already ended", () => {
    const ms = [m(1, RAUF, ABDAAL, RAUF), m(2, RAUF, ABDAAL, RAUF), m(3, RAUF, ABDAAL, ABDAAL)];
    expect(seasonBestStreak(ms, PLAYERS)).toEqual({ personId: RAUF, count: 2 });
    expect(currentStreak(ms, RAUF)).toBe(0);
  });

  it("best role is null with fewer than 2 matches in every role", () => {
    expect(bestRole([m(1, RAUF, ABDAAL, RAUF, 0, 0, "Tank")], RAUF)).toBeNull();
  });

  it("blank roles and unknown heroes from old imports are skipped, not counted", () => {
    const ms = [m(1, RAUF, ABDAAL, RAUF, 0, 0, null)];
    expect(mostPlayedRole(ms)).toBeNull();
    expect(winRateByRole(ms, RAUF).size).toBe(0);
    expect(mostPickedHeroes(ms, heroNames)).toEqual([]);
    expect(signatureHero(ms, RAUF, heroNames)).toBeNull();
  });

  it("mirror picks count once per side", () => {
    const brody = heroId("Brody");
    const mirror: StatsMatch = { ...m(1, RAUF, ABDAAL, RAUF), character1Id: brody, character2Id: brody };
    expect(mostPickedHeroes([mirror], heroNames)).toEqual([{ characterId: brody, picks: 2, wins: 1 }]);
  });
});
