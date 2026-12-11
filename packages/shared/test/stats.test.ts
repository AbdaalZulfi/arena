import { describe, expect, it } from "vitest";
import {
  currentStreak,
  form,
  formatKd,
  formatWinPct,
  headToHead,
  headToHeadPairs,
  hotStreak,
  leader,
  mostPickedHeroes,
  netWins,
  race,
  recentMeetings,
  playerHeroes,
  playerLine,
  seasonBestStreak,
  signatureHero,
  faceHero,
  standings,
  winRateByRole,
  type StatsMatch,
} from "../src";
import { ABDAAL, ARSALAN, PLAYERS, RAUF, heroId, heroNames, seasonOne } from "./fixtures/seed";

/** Build a match quickly for the edge-case tests. */
function m(matchNo: number, p1: number, p2: number, winner: number, s1 = 0, s2 = 0, role: string | null = "Fighter"): StatsMatch {
  return { matchNo, role, player1Id: p1, character1Id: null, player2Id: p2, character2Id: null, winnerId: winner, score1: s1, score2: s2 };
}

describe("reference season (PLAN.md 3.8, 46 matches)", () => {
  it("standings match the reference table, in standings order", () => {
    const rows = standings(seasonOne, PLAYERS).map((r) => ({
      userId: r.userId,
      played: r.played,
      wins: r.wins,
      losses: r.losses,
      winPct: formatWinPct(r.wins, r.played),
      kills: r.kills,
      deaths: r.deaths,
      kd: formatKd(r.kills, r.deaths),
    }));
    expect(rows).toEqual([
      { userId: RAUF, played: 29, wins: 21, losses: 8, winPct: "72.4%", kills: 54, deaths: 26, kd: "2.08" },
      { userId: ARSALAN, played: 32, wins: 14, losses: 18, winPct: "43.8%", kills: 38, deaths: 53, kd: "0.72" },
      { userId: ABDAAL, played: 31, wins: 11, losses: 20, winPct: "35.5%", kills: 39, deaths: 52, kd: "0.75" },
    ]);
  });

  it("leader is Rauf", () => {
    expect(leader(standings(seasonOne, PLAYERS))?.userId).toBe(RAUF);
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

  it("current streaks and the hot streak headline", () => {
    expect(PLAYERS.map((p) => currentStreak(seasonOne, p))).toEqual([2, 0, 3]);
    expect(hotStreak(seasonOne, PLAYERS)).toEqual({ userId: ARSALAN, count: 3 });
  });

  it("season-best streak is Rauf with 11", () => {
    expect(seasonBestStreak(seasonOne, PLAYERS)).toEqual({ userId: RAUF, count: 11 });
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

  it("signature hero is the player's most picked", () => {
    expect(signatureHero(seasonOne, ABDAAL, heroNames)).toEqual({ characterId: heroId("Lesley"), picks: 3 });
    expect(signatureHero(seasonOne, RAUF, heroNames)).toEqual({ characterId: heroId("Esmeralda"), picks: 3 });
    expect(signatureHero(seasonOne, ARSALAN, heroNames)).toEqual({ characterId: heroId("Brody"), picks: 5 });
  });

  it("net wins track the season (Rauf peaks at +16 after 25, ends +13)", () => {
    const rauf = netWins(seasonOne, RAUF);
    expect(rauf).toHaveLength(29);
    expect(rauf[0]).toEqual({ matchNo: 1, opponentId: ABDAAL, won: true, net: 1 });
    expect(Math.max(...rauf.map((p) => p.net))).toBe(16);
    expect(rauf.find((p) => p.net === 16)?.matchNo).toBe(25);
    expect(rauf.at(-1)?.net).toBe(13);
    expect(netWins(seasonOne, ARSALAN).at(-1)?.net).toBe(-4);
    expect(netWins([], RAUF)).toEqual([]);
  });

  it("the race holds every player's net after each league match", () => {
    const r = race(seasonOne, PLAYERS);
    expect(r.matchNos).toHaveLength(46);
    for (const id of PLAYERS) expect(r.series.get(id)).toHaveLength(47);
    expect(r.series.get(RAUF)![0]).toBe(0);
    expect(r.series.get(RAUF)!.at(-1)).toBe(13);
    expect(r.series.get(ARSALAN)!.at(-1)).toBe(-4);
    expect(r.series.get(ABDAAL)!.at(-1)).toBe(-9);
    // Rauf sat out match 12 (Arsalan v Abdaal): his value carries over.
    const i = r.matchNos.indexOf(12) + 1;
    expect(r.series.get(RAUF)![i]).toBe(r.series.get(RAUF)![i - 1]);
  });

  it("recent meetings list the winners between two players, oldest first", () => {
    // Rauf v Arsalan: ... 40 Rauf, 42 Arsalan, 43 Arsalan.
    expect(recentMeetings(seasonOne, RAUF, ARSALAN, 3)).toEqual([RAUF, ARSALAN, ARSALAN]);
    expect(recentMeetings(seasonOne, ARSALAN, ABDAAL, 2)).toEqual([ABDAAL, ARSALAN]);
    expect(recentMeetings([], RAUF, ARSALAN)).toEqual([]);
  });

  it("player heroes count only that player's side", () => {
    const heroes = playerHeroes(seasonOne, ARSALAN, heroNames, 3);
    expect(heroes[0]).toMatchObject({ characterId: heroId("Brody"), picks: 5 });
    expect(heroes).toHaveLength(3);
    const total = playerHeroes(seasonOne, RAUF, heroNames, 99).reduce((n, h) => n + h.picks, 0);
    expect(total).toBeLessThanOrEqual(29);
  });

  it("does not depend on the order matches arrive in", () => {
    const shuffled = [...seasonOne].reverse();
    expect(standings(shuffled, PLAYERS)).toEqual(standings(seasonOne, PLAYERS));
    expect(form(shuffled, ARSALAN)).toEqual(form(seasonOne, ARSALAN));
    expect(hotStreak(shuffled, PLAYERS)).toEqual(hotStreak(seasonOne, PLAYERS));
    expect(netWins(shuffled, RAUF)).toEqual(netWins(seasonOne, RAUF));
  });
});

describe("the winner is recorded, never derived from kills", () => {
  const draws = seasonOne.filter((x) => [22, 30, 31].includes(x.matchNo));

  it("uses the stored winner on kill draws (matches 22, 30, 31)", () => {
    expect(draws.map((x) => [x.score1, x.score2])).toEqual([[1, 1], [0, 0], [2, 2]]);
    const rows = standings(draws, PLAYERS);
    expect(rows.find((r) => r.userId === RAUF)?.wins).toBe(1); // match 22, 1-1
    expect(rows.find((r) => r.userId === ARSALAN)?.wins).toBe(2); // 30 (0-0) and 31 (2-2)
    expect(rows.find((r) => r.userId === ABDAAL)?.wins).toBe(0);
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
    expect(rows.map((r) => r.userId)).toEqual([ARSALAN, ABDAAL, RAUF]);
  });

  it("hot streak is hidden when nobody is on a streak", () => {
    expect(hotStreak([m(1, RAUF, ABDAAL, RAUF), m(2, RAUF, ABDAAL, ABDAAL)], [RAUF])).toBeNull();
    expect(hotStreak([], PLAYERS)).toBeNull();
  });

  it("hot streak ties go to the more recent last win", () => {
    const ms = [m(1, RAUF, ARSALAN, RAUF), m(2, ABDAAL, ARSALAN, ABDAAL)];
    expect(hotStreak(ms, PLAYERS)).toEqual({ userId: ABDAAL, count: 1 });
  });

  it("season-best streak can be one that already ended", () => {
    const ms = [m(1, RAUF, ABDAAL, RAUF), m(2, RAUF, ABDAAL, RAUF), m(3, RAUF, ABDAAL, ABDAAL)];
    expect(seasonBestStreak(ms, PLAYERS)).toEqual({ userId: RAUF, count: 2 });
    expect(currentStreak(ms, RAUF)).toBe(0);
  });

  it("blank roles and unknown heroes from old imports are skipped, not counted", () => {
    const ms = [m(1, RAUF, ABDAAL, RAUF, 0, 0, null)];
    expect(winRateByRole(ms, RAUF).size).toBe(0);
    expect(mostPickedHeroes(ms, heroNames)).toEqual([]);
    expect(signatureHero(ms, RAUF, heroNames)).toBeNull();
  });

  describe("face hero (won with most)", () => {
    const ALICE = 901;
    const BRODY = 902;
    const CLINT = 903;
    const names = new Map([[ALICE, "Alice"], [BRODY, "Brody"], [CLINT, "Clint"]]);
    const play = (no: number, role: string, hero: number, won: boolean): StatsMatch => ({
      ...m(no, RAUF, ABDAAL, won ? RAUF : ABDAAL, 1, 0, role),
      character1Id: hero,
    });

    it("prefers wins over picks", () => {
      // Alice: 3 picks, 1 win. Brody: 2 picks, 2 wins.
      const ms = [play(1, "Mage", ALICE, false), play(2, "Mage", ALICE, false), play(3, "Mage", ALICE, true), play(4, "Marksman", BRODY, true), play(5, "Marksman", BRODY, true)];
      expect(faceHero(ms, RAUF, names)).toEqual({ characterId: BRODY, picks: 2, wins: 2 });
    });

    it("breaks a wins tie on picks, then the role he plays most, then the name", () => {
      // Alice 1 win in 2 picks, Brody 1 win in 1 pick: picks decide.
      expect(faceHero([play(1, "Mage", ALICE, true), play(2, "Mage", ALICE, false), play(3, "Marksman", BRODY, true)], RAUF, names)?.characterId).toBe(ALICE);
      // Brody and Clint 1 win in 1 pick each; Rauf plays more Tank rounds: Clint (Tank) wins it.
      const roles = new Map([[BRODY, ["Marksman"]], [CLINT, ["Tank"]]]);
      const ms = [play(1, "Marksman", BRODY, true), play(2, "Tank", CLINT, true), { ...m(3, RAUF, ABDAAL, ABDAAL, 0, 1, "Tank") }];
      expect(faceHero(ms, RAUF, names, roles)?.characterId).toBe(CLINT);
      // Without roles: the name (Brody before Clint).
      expect(faceHero(ms, RAUF, names)?.characterId).toBe(BRODY);
    });

    it("falls back to most picked when he hasn't won yet, and null with no picks", () => {
      expect(faceHero([play(1, "Mage", ALICE, false), play(2, "Mage", ALICE, false), play(3, "Tank", CLINT, false)], RAUF, names)?.characterId).toBe(ALICE);
      expect(faceHero([], RAUF, names)).toBeNull();
    });
  });

  describe("signature hero ties", () => {
    // Rauf plays Alice (Mage) twice and Brody (Marksman) twice; he has played more Marksman rounds.
    const ALICE = 901;
    const BRODY = 902;
    const names = new Map([[ALICE, "Alice"], [BRODY, "Brody"]]);
    const pick = (no: number, role: string, hero: number | null): StatsMatch => ({
      ...m(no, RAUF, ABDAAL, RAUF, 1, 0, role),
      character1Id: hero,
    });
    const ms = [pick(1, "Mage", ALICE), pick(2, "Mage", ALICE), pick(3, "Marksman", BRODY), pick(4, "Marksman", BRODY), pick(5, "Marksman", null)];

    it("goes to the hero of the role he has played most", () => {
      const roles = new Map([[ALICE, ["Mage"]], [BRODY, ["Marksman"]]]);
      expect(signatureHero(ms, RAUF, names, roles)).toEqual({ characterId: BRODY, picks: 2 });
    });

    it("counts a two-role hero's better role", () => {
      const roles = new Map([[ALICE, ["Mage", "Marksman"]], [BRODY, ["Marksman"]]]);
      // Both now score 3 Marksman rounds, so the name decides.
      expect(signatureHero(ms, RAUF, names, roles)).toEqual({ characterId: ALICE, picks: 2 });
    });

    it("falls back to the name when roles tie or are unknown", () => {
      expect(signatureHero(ms, RAUF, names)).toEqual({ characterId: ALICE, picks: 2 });
      const roles = new Map([[ALICE, ["Tank"]], [BRODY, ["Tank"]]]);
      expect(signatureHero(ms, RAUF, names, roles)).toEqual({ characterId: ALICE, picks: 2 });
    });

    it("never lets roles beat more picks", () => {
      const roles = new Map([[ALICE, ["Mage"]], [BRODY, ["Marksman"]]]);
      expect(signatureHero([...ms, pick(6, "Mage", ALICE)], RAUF, names, roles)).toEqual({ characterId: ALICE, picks: 3 });
    });
  });

  it("mirror picks count once per side", () => {
    const brody = heroId("Brody");
    const mirror: StatsMatch = { ...m(1, RAUF, ABDAAL, RAUF), character1Id: brody, character2Id: brody };
    expect(mostPickedHeroes([mirror], heroNames)).toEqual([{ characterId: brody, picks: 2, wins: 1 }]);
  });
});
