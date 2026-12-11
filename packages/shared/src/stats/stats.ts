/**
 * Season stats, PLAN.md section 3.8. Pure functions over one season's live matches.
 * The server returns raw matches; the app computes everything here.
 */
import type {
  HeadToHead,
  HeadToHeadRow,
  HeroPicks,
  PlayerLine,
  RaceLine,
  Result,
  RoleRecord,
  StatsMatch,
  StreakHolder,
} from "./types";

/** Matches in time order (save order = matchNo). Never mutates the input. */
export function inSeasonOrder(matches: readonly StatsMatch[]): StatsMatch[] {
  return [...matches].sort((a, b) => a.matchNo - b.matchNo);
}

function involves(match: StatsMatch, personId: number): boolean {
  return match.person1Id === personId || match.person2Id === personId;
}

/** One player's side of a match: their kills, the opponent's kills, their hero, and whether they won. */
function sideOf(match: StatsMatch, personId: number) {
  const isP1 = match.person1Id === personId;
  return {
    kills: isP1 ? match.score1 : match.score2,
    deaths: isP1 ? match.score2 : match.score1,
    characterId: isP1 ? match.character1Id : match.character2Id,
    won: match.winnerId === personId,
  };
}

function resultsOf(matches: readonly StatsMatch[], personId: number): boolean[] {
  return inSeasonOrder(matches)
    .filter((x) => involves(x, personId))
    .map((x) => x.winnerId === personId);
}

// ---------------------------------------------------------------- standings

export function playerLine(matches: readonly StatsMatch[], personId: number): PlayerLine {
  let played = 0;
  let wins = 0;
  let kills = 0;
  let deaths = 0;
  for (const match of matches) {
    if (!involves(match, personId)) continue;
    const side = sideOf(match, personId);
    played += 1;
    if (side.won) wins += 1;
    kills += side.kills;
    deaths += side.deaths;
  }
  return { personId, played, wins, losses: played - wins, winRate: played === 0 ? null : wins / played, kills, deaths };
}

/**
 * One line per player, ordered by wins desc, then win % desc.
 * Players with equal wins and win % keep the order of `personIds` (league order).
 */
export function standings(matches: readonly StatsMatch[], personIds: readonly number[]): PlayerLine[] {
  return personIds
    .map((id) => playerLine(matches, id))
    .sort((a, b) => b.wins - a.wins || (b.winRate ?? -1) - (a.winRate ?? -1));
}

/** Top of the standings, if they've played at least one match. */
export function leader(rows: readonly PlayerLine[]): PlayerLine | null {
  const top = rows[0];
  return top && top.played > 0 ? top : null;
}

export function totalKills(matches: readonly StatsMatch[]): number {
  return matches.reduce((sum, x) => sum + x.score1 + x.score2, 0);
}

// ---------------------------------------------------------------- form and streaks

/** Last `count` results, oldest first. */
export function form(matches: readonly StatsMatch[], personId: number, count = 10): Result[] {
  return resultsOf(matches, personId)
    .slice(-count)
    .map((won) => (won ? "W" : "L"));
}

/** Consecutive wins counted back from the player's latest match. */
export function currentStreak(matches: readonly StatsMatch[], personId: number): number {
  const results = resultsOf(matches, personId);
  let count = 0;
  for (let i = results.length - 1; i >= 0 && results[i]; i -= 1) count += 1;
  return count;
}

/** Longest run of consecutive wins at any point in the season. */
export function bestStreak(matches: readonly StatsMatch[], personId: number): number {
  let best = 0;
  let run = 0;
  for (const won of resultsOf(matches, personId)) {
    run = won ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/**
 * Hot streak headline: the highest current streak. Ties go to the player whose last win is
 * more recent. Null when nobody is on a streak.
 */
export function hotStreak(matches: readonly StatsMatch[], personIds: readonly number[]): StreakHolder | null {
  const ordered = inSeasonOrder(matches);
  const lastWinNo = (id: number): number => {
    for (let i = ordered.length - 1; i >= 0; i -= 1) if (ordered[i]!.winnerId === id) return ordered[i]!.matchNo;
    return 0;
  };
  let best: (StreakHolder & { lastWin: number }) | null = null;
  for (const personId of personIds) {
    const count = currentStreak(ordered, personId);
    if (count === 0) continue;
    const lastWin = lastWinNo(personId);
    if (!best || count > best.count || (count === best.count && lastWin > best.lastWin)) best = { personId, count, lastWin };
  }
  return best ? { personId: best.personId, count: best.count } : null;
}

/** Longest win run this season across players. Ties keep `personIds` order. Null when nobody has won. */
export function seasonBestStreak(matches: readonly StatsMatch[], personIds: readonly number[]): StreakHolder | null {
  let best: StreakHolder | null = null;
  for (const personId of personIds) {
    const count = bestStreak(matches, personId);
    if (count > 0 && (!best || count > best.count)) best = { personId, count };
  }
  return best;
}

// ---------------------------------------------------------------- head to head

/** Wins of A over B and of B over A, in matches between them only. */
export function headToHead(matches: readonly StatsMatch[], aId: number, bId: number): HeadToHead {
  let aWins = 0;
  let bWins = 0;
  for (const match of matches) {
    if (!involves(match, aId) || !involves(match, bId)) continue;
    if (match.winnerId === aId) aWins += 1;
    else bWins += 1;
  }
  return { aWins, bWins, played: aWins + bWins };
}

/** Every unordered pair of `personIds`, in list order (A before B as listed). */
export function headToHeadPairs(matches: readonly StatsMatch[], personIds: readonly number[]): HeadToHeadRow[] {
  const rows: HeadToHeadRow[] = [];
  personIds.forEach((aId, i) => {
    for (const bId of personIds.slice(i + 1)) rows.push({ aId, bId, ...headToHead(matches, aId, bId) });
  });
  return rows;
}

// ---------------------------------------------------------------- roles

/** Per role: matches and wins for one player. Matches without a role are skipped. */
export function winRateByRole(matches: readonly StatsMatch[], personId: number): Map<string, RoleRecord> {
  const byRole = new Map<string, RoleRecord>();
  for (const match of matches) {
    if (match.role === null || !involves(match, personId)) continue;
    const record = byRole.get(match.role) ?? { played: 0, wins: 0 };
    byRole.set(match.role, {
      played: record.played + 1,
      wins: record.wins + (match.winnerId === personId ? 1 : 0),
    });
  }
  return byRole;
}

/**
 * Highest win % among roles with at least 2 matches.
 * Ties: more matches first, then alphabetical. Null when no role qualifies.
 */
export function bestRole(matches: readonly StatsMatch[], personId: number): string | null {
  const ranked = [...winRateByRole(matches, personId)]
    .filter(([, r]) => r.played >= 2)
    .sort(([roleA, a], [roleB, b]) => b.wins / b.played - a.wins / a.played || b.played - a.played || roleA.localeCompare(roleB));
  return ranked[0]?.[0] ?? null;
}

/** Role with the most matches (ties alphabetical). Null when no match has a role. */
export function mostPlayedRole(matches: readonly StatsMatch[]): { role: string; count: number } | null {
  const counts = new Map<string, number>();
  for (const match of matches) if (match.role !== null) counts.set(match.role, (counts.get(match.role) ?? 0) + 1);
  const ranked = [...counts].sort(([roleA, a], [roleB, b]) => b - a || roleA.localeCompare(roleB));
  const top = ranked[0];
  return top ? { role: top[0], count: top[1] } : null;
}

// ---------------------------------------------------------------- heroes

function byPicksThenName(names: ReadonlyMap<number, string>) {
  return (a: { characterId: number; picks: number }, b: { characterId: number; picks: number }): number =>
    b.picks - a.picks || (names.get(a.characterId) ?? "").localeCompare(names.get(b.characterId) ?? "");
}

/**
 * Picks counted across both sides (a mirror match counts twice); wins = picks where that side won.
 * Top `limit` by picks, ties alphabetical by name. Unknown heroes are skipped.
 */
export function mostPickedHeroes(
  matches: readonly StatsMatch[],
  names: ReadonlyMap<number, string>,
  limit = 8,
): HeroPicks[] {
  const tally = new Map<number, HeroPicks>();
  const add = (characterId: number | null, won: boolean): void => {
    if (characterId === null) return;
    const row = tally.get(characterId) ?? { characterId, picks: 0, wins: 0 };
    tally.set(characterId, { characterId, picks: row.picks + 1, wins: row.wins + (won ? 1 : 0) });
  };
  for (const match of matches) {
    add(match.character1Id, match.winnerId === match.person1Id);
    add(match.character2Id, match.winnerId === match.person2Id);
  }
  return [...tally.values()].sort(byPicksThenName(names)).slice(0, limit);
}

/** The player's most-picked hero (ties alphabetical). Null when they have no known picks. */
export function signatureHero(
  matches: readonly StatsMatch[],
  personId: number,
  names: ReadonlyMap<number, string>,
): { characterId: number; picks: number } | null {
  const picks = new Map<number, number>();
  for (const match of matches) {
    if (!involves(match, personId)) continue;
    const { characterId } = sideOf(match, personId);
    if (characterId !== null) picks.set(characterId, (picks.get(characterId) ?? 0) + 1);
  }
  const ranked = [...picks].map(([characterId, count]) => ({ characterId, picks: count })).sort(byPicksThenName(names));
  return ranked[0] ?? null;
}

// ---------------------------------------------------------------- race

/** Cumulative wins per player after match 0..N, in `personIds` order. */
export function seasonRace(matches: readonly StatsMatch[], personIds: readonly number[]): RaceLine[] {
  const ordered = inSeasonOrder(matches);
  return personIds.map((personId) => {
    const points = [0];
    for (const match of ordered) points.push(points[points.length - 1]! + (match.winnerId === personId ? 1 : 0));
    return { personId, points };
  });
}
