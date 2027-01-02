/**
 * The coins on Stats (PLAN.md 8.4, 2027-01-02): a season told night by night, and the best player in each
 * role. Pure functions; pass live matches of one season only.
 */
import { inSeasonOrder, winRateByRole } from "./stats";
import type { StatsMatch } from "./types";

export interface GameNight<T> {
  /** What `nightOf` said for its matches. */
  key: string;
  /** Oldest first. */
  matches: T[];
}

/** The season's matches grouped by the night they were played, latest night first. */
export function gameNights<T extends StatsMatch>(matches: readonly T[], nightOf: (match: T) => string): GameNight<T>[] {
  const nights = new Map<string, T[]>();
  for (const match of inSeasonOrder(matches) as T[]) {
    const key = nightOf(match);
    const list = nights.get(key);
    if (list) list.push(match);
    else nights.set(key, [match]);
  }
  return [...nights].map(([key, list]) => ({ key, matches: list })).reverse();
}

export interface RoleBest {
  role: string;
  /** Who's best; two or more when they're exactly level, none while nobody has won in the role. */
  userIds: number[];
  wins: number;
  played: number;
}

/**
 * The best player in each role by win rate. Only those with at least half as many games in the role as
 * whoever played it most count, so one lucky win doesn't beat nine of ten. Level rates go to more wins.
 */
export function bestInRoles(matches: readonly StatsMatch[], userIds: readonly number[], roles: readonly string[]): RoleBest[] {
  const records = userIds.map((userId) => ({ userId, byRole: winRateByRole(matches, userId) }));
  return roles.map((role) => {
    const lines = records.map(({ userId, byRole }) => ({ userId, wins: 0, played: 0, ...byRole.get(role) }));
    const most = Math.max(0, ...lines.map((l) => l.played));
    const able = lines
      .filter((l) => l.wins > 0 && l.played * 2 >= most)
      .sort((a, b) => b.wins / b.played - a.wins / a.played || b.wins - a.wins);
    const top = able[0];
    if (!top) return { role, userIds: [], wins: 0, played: 0 };
    const level = able.filter((l) => l.wins === top.wins && l.played === top.played);
    return { role, userIds: level.map((l) => l.userId), wins: top.wins, played: top.played };
  });
}
