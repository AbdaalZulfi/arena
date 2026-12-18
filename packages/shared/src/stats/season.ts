import { bestStreak, inSeasonOrder, playerHeroes, playerLine } from "./stats";
import type { HeroPicks, PlayerLine, StatsMatch } from "./types";

export interface Versus {
  userId: number;
  wins: number;
  losses: number;
}

/** One player's season, the way the recap and the poster tell it (PLAN.md 8.8). */
export interface SeasonStory {
  line: PlayerLine;
  /** Every match in order: won or lost. */
  results: boolean[];
  bestStreak: number;
  /** Most played hero. Ties: the one with more wins, then alphabetical. */
  main: HeroPicks | null;
  /** The hero that carried you: most wins (1+). Ties: fewer matches, then alphabetical. */
  carry: HeroPicks | null;
  /** Best win rate over 2+ matches, above half. Ties: more matches, then alphabetical. */
  best: HeroPicks | null;
  /** The hero to let go of: the worst win rate under half over 2+ matches, else one that only ever lost. */
  drop: HeroPicks | null;
  /** The most one-sided rivalry, either way. Ties: more matches. */
  rival: Versus | null;
  /** Best round role over 4+ matches, above half. */
  role: { name: string; wins: number; losses: number } | null;
}

const rate = (r: { wins: number; picks: number }) => r.wins / r.picks;

export function seasonStory(matches: readonly StatsMatch[], userId: number, heroNames: ReadonlyMap<number, string>): SeasonStory {
  const mine = inSeasonOrder(matches).filter((m) => m.player1Id === userId || m.player2Id === userId);
  // playerHeroes sorts by picks, then name; the sorts below are stable, so name stays the last word.
  const heroes = playerHeroes(mine, userId, heroNames, Number.MAX_SAFE_INTEGER);
  const twice = heroes.filter((h) => h.picks >= 2);
  const worst = (list: HeroPicks[]) => [...list].sort((a, b) => rate(a) - rate(b) || b.picks - a.picks)[0] ?? null;

  const versus = new Map<number, Versus>();
  const roles = new Map<string, { name: string; wins: number; losses: number }>();
  for (const m of mine) {
    const other = m.player1Id === userId ? m.player2Id : m.player1Id;
    const won = m.winnerId === userId;
    const v = versus.get(other) ?? { userId: other, wins: 0, losses: 0 };
    versus.set(other, { ...v, wins: v.wins + (won ? 1 : 0), losses: v.losses + (won ? 0 : 1) });
    if (m.role === null) continue;
    const r = roles.get(m.role) ?? { name: m.role, wins: 0, losses: 0 };
    roles.set(m.role, { ...r, wins: r.wins + (won ? 1 : 0), losses: r.losses + (won ? 0 : 1) });
  }
  const gap = (v: Versus) => Math.abs(v.wins - v.losses);
  const total = (v: { wins: number; losses: number }) => v.wins + v.losses;

  return {
    line: playerLine(mine, userId),
    results: mine.map((m) => m.winnerId === userId),
    bestStreak: bestStreak(mine, userId),
    main: [...heroes].sort((a, b) => b.picks - a.picks || b.wins - a.wins)[0] ?? null,
    carry: [...heroes].filter((h) => h.wins > 0).sort((a, b) => b.wins - a.wins || a.picks - b.picks)[0] ?? null,
    best: [...twice].filter((h) => rate(h) > 0.5).sort((a, b) => rate(b) - rate(a) || b.picks - a.picks)[0] ?? null,
    drop: worst(twice.filter((h) => rate(h) < 0.5)) ?? worst(heroes.filter((h) => h.wins === 0)),
    rival: [...versus.values()].sort((a, b) => gap(b) - gap(a) || total(b) - total(a))[0] ?? null,
    role:
      [...roles.values()]
        .filter((r) => total(r) >= 4 && r.wins > r.losses)
        .sort((a, b) => b.wins / total(b) - a.wins / total(a) || total(b) - total(a))[0] ?? null,
  };
}
