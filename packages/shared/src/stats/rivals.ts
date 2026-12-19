/**
 * The 2026-12-17 Stats (PLAN.md 3.8, 8.4): what it takes to move up, one rivalry in depth, and the
 * record book across every season. Pure functions; pass live matches only.
 */
import { inSeasonOrder, playerLine } from "./stats";
import type { PlayerLine, StatsMatch } from "./types";

function involves(match: StatsMatch, userId: number): boolean {
  return match.player1Id === userId || match.player2Id === userId;
}

/** True when `a` stands above `b` by the standings order (wins, then win %). Ties keep b above. */
function above(a: PlayerLine, b: PlayerLine): boolean {
  if (a.wins !== b.wins) return a.wins > b.wins;
  return (a.winRate ?? -1) > (b.winRate ?? -1);
}

/**
 * The fewest wins in a row over `aboveId` that put `userId` above them by the standings order.
 * Each of those matches counts for both. 0 when they're already above. Capped at 999.
 */
export function winsToMoveUp(matches: readonly StatsMatch[], userId: number, aboveId: number): number {
  const me = playerLine(matches, userId);
  const them = playerLine(matches, aboveId);
  for (let x = 0; x < 1000; x++) {
    const a = { ...me, wins: me.wins + x, played: me.played + x, winRate: (me.wins + x) / (me.played + x || 1) };
    const b = { ...them, played: them.played + x, winRate: them.played + x === 0 ? null : them.wins / (them.played + x) };
    if (above(a, b)) return x;
  }
  return 999;
}

/** One match from A's side. */
export interface RivalryMatch {
  matchNo: number;
  role: string | null;
  aHero: number | null;
  bHero: number | null;
  aKills: number;
  bKills: number;
  aWon: boolean;
}

export interface RoleLean {
  role: string;
  aWins: number;
  bWins: number;
}

export interface Rivalry {
  aId: number;
  bId: number;
  aWins: number;
  bWins: number;
  aKills: number;
  bKills: number;
  /** Oldest first. */
  matches: RivalryMatch[];
  /** Roles played, the ones leaning hardest to A first, the ones leaning to B last. */
  roles: RoleLean[];
  /** Record in matches decided by one kill. */
  close: { aWins: number; bWins: number };
  /** The most telling true thing about them (PLAN.md 3.8, "Rivalry line"). */
  line: string;
  /** A second line for the rivalry page, different from `line` when there is one. */
  say: string;
}

/**
 * A against B in depth. `nameOf` writes the line; roles keep the order they're played in when they
 * lean the same.
 */
export function rivalry(matches: readonly StatsMatch[], aId: number, bId: number, nameOf: (id: number) => string): Rivalry {
  const list: RivalryMatch[] = inSeasonOrder(matches)
    .filter((m) => involves(m, aId) && involves(m, bId))
    .map((m) => {
      const aFirst = m.player1Id === aId;
      return {
        matchNo: m.matchNo,
        role: m.role,
        aHero: aFirst ? m.character1Id : m.character2Id,
        bHero: aFirst ? m.character2Id : m.character1Id,
        aKills: aFirst ? m.score1 : m.score2,
        bKills: aFirst ? m.score2 : m.score1,
        aWon: m.winnerId === aId,
      };
    });
  const aWins = list.filter((m) => m.aWon).length;
  const bWins = list.length - aWins;
  const roleMap = new Map<string, RoleLean>();
  for (const m of list) {
    if (m.role === null) continue;
    const r = roleMap.get(m.role) ?? { role: m.role, aWins: 0, bWins: 0 };
    if (m.aWon) r.aWins += 1;
    else r.bWins += 1;
    roleMap.set(m.role, r);
  }
  // Lean: (a − b) / (a + b + 2), so 2–0 leans more than 1–0 and 4–2 less than 2–0.
  const lean = (r: RoleLean) => (r.aWins - r.bWins) / (r.aWins + r.bWins + 2);
  const roles = [...roleMap.values()].sort((x, y) => lean(y) - lean(x));
  const oneKill = list.filter((m) => Math.abs(m.aKills - m.bKills) === 1);
  const close = { aWins: oneKill.filter((m) => m.aWon).length, bWins: oneKill.filter((m) => !m.aWon).length };
  const aKills = list.reduce((t, m) => t + m.aKills, 0);
  const bKills = list.reduce((t, m) => t + m.bKills, 0);

  const lines: string[] = [];
  // A role one of them has never lost, 3 or more wins: the loser's record on it.
  const shutout = [...roleMap.values()]
    .filter((r) => (r.aWins >= 3 && r.bWins === 0) || (r.bWins >= 3 && r.aWins === 0))
    .sort((x, y) => Math.max(y.aWins, y.bWins) - Math.max(x.aWins, x.bWins))[0];
  if (shutout) {
    const loser = shutout.aWins > 0 ? bId : aId;
    lines.push(`${nameOf(loser)} is 0–${Math.max(shutout.aWins, shutout.bWins)} on ${shutout.role}`);
  }
  if (Math.abs(close.aWins - close.bWins) >= 3 && Math.min(close.aWins, close.bWins) === 0) {
    lines.push(`${nameOf(close.aWins > close.bWins ? aId : bId)} wins the close ones`);
  }
  const behind = aWins < bWins ? aId : bWins < aWins ? bId : null;
  if (behind !== null) {
    const last = list.slice(-6);
    const took = last.filter((m) => m.aWon === (behind === aId)).length;
    if (last.length === 6 && took >= 4) lines.push(`${nameOf(behind)} took ${took} of the last 6`);
    const [mine, theirs] = behind === aId ? [aKills, bKills] : [bKills, aKills];
    if (mine > theirs) lines.push(`${nameOf(behind)} has more kills, ${mine} to ${theirs}`);
  }
  // Nothing stood out: how many they've played.
  const line = lines[0] ?? `${list.length} played`;
  return { aId, bId, aWins, bWins, aKills, bKills, matches: list, roles, close, line, say: lines[1] ?? line };
}

/** Every pair that has played, most played first; in each, the one ahead is A. */
export function rivalries(matches: readonly StatsMatch[], userIds: readonly number[], nameOf: (id: number) => string): Rivalry[] {
  const out: Rivalry[] = [];
  userIds.forEach((x, i) => {
    for (const y of userIds.slice(i + 1)) {
      const r = rivalry(matches, x, y, nameOf);
      if (r.matches.length === 0) continue;
      out.push(r.bWins > r.aWins ? rivalry(matches, y, x, nameOf) : r);
    }
  });
  return out.sort((p, q) => q.matches.length - p.matches.length);
}

export interface BookRecord {
  /** Which record: the longest win run, wins without dying, wins by one kill, the longest losing run. */
  key: "streak" | "flawless" | "clutch" | "losing";
  /** The number that is the record: the run's length, or the wins. */
  count: number;
  /** "11", or "6–2" for a record. */
  value: string;
  what: string;
  holders: number[];
}

/** Longest run of `won` results per player, in time order. */
function longestRun(matches: StatsMatch[], userId: number, won: boolean): number {
  let best = 0;
  let run = 0;
  for (const m of matches) {
    if (!involves(m, userId)) continue;
    run = (m.winnerId === userId) === won ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** Ties list everyone; nothing to show when the best is 0. */
function best(userIds: readonly number[], score: (id: number) => number): { value: number; holders: number[] } | null {
  const scores = userIds.map((id) => [id, score(id)] as const);
  const top = Math.max(0, ...scores.map(([, s]) => s));
  return top > 0 ? { value: top, holders: scores.filter(([, s]) => s === top).map(([id]) => id) } : null;
}

/** The fewest one-kill matches a record there needs. */
const CLOSE_MIN = 5;

/**
 * The record book (PLAN.md 3.8), over every season's matches: longest win run, most wins without
 * dying, best record when one kill decides it, longest losing run. A record nobody has is left out.
 * Runs go in matchNo order, so pass matches of one league; seasons follow each other in matchNo.
 */
export function recordBook(matches: readonly StatsMatch[], userIds: readonly number[]): BookRecord[] {
  const ordered = inSeasonOrder(matches);
  const out: BookRecord[] = [];
  const wins = best(userIds, (id) => longestRun(ordered, id, true));
  if (wins) out.push({ key: "streak", count: wins.value, value: String(wins.value), what: `${wins.value === 1 ? "win" : "wins"} in a row`, holders: wins.holders });
  const clean = best(userIds, (id) =>
    ordered.filter((m) => m.winnerId === id && (m.player1Id === id ? m.score2 : m.score1) === 0).length,
  );
  if (clean) out.push({ key: "flawless", count: clean.value, value: String(clean.value), what: `${clean.value === 1 ? "win" : "wins"} without dying`, holders: clean.holders });
  const close = userIds
    .map((id) => {
      const mine = ordered.filter((m) => involves(m, id) && Math.abs(m.score1 - m.score2) === 1);
      const w = mine.filter((m) => m.winnerId === id).length;
      return { id, w, l: mine.length - w, n: mine.length };
    })
    .filter((c) => c.n >= CLOSE_MIN && c.w > 0)
    .sort((x, y) => y.w / y.n - x.w / x.n || y.w - x.w);
  if (close[0]) {
    const top = close[0];
    out.push({
      key: "clutch",
      count: top.w,
      value: `${top.w}–${top.l}`,
      what: "when one kill decides it",
      holders: close.filter((c) => c.w === top.w && c.l === top.l).map((c) => c.id),
    });
  }
  const losses = best(userIds, (id) => longestRun(ordered, id, false));
  if (losses) out.push({ key: "losing", count: losses.value, value: String(losses.value), what: `${losses.value === 1 ? "loss" : "losses"} in a row`, holders: losses.holders });
  return out;
}
