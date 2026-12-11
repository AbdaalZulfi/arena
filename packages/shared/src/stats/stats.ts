/**
 * MLBB season stats, PLAN.md section 3.8. Pure functions over one season's live matches.
 * (Most played role, best role, season race and total kills were cut on 2026-12-11.)
 * The server returns raw matches; the app computes everything here.
 */
import type {
  HeadToHead,
  HeadToHeadRow,
  HeroPicks,
  PlayerLine,
  Result,
  RoleRecord,
  StatsMatch,
  StreakHolder,
  NetWinsPoint,
  Race,
} from "./types";

/** Matches in time order (save order = matchNo). Never mutates the input. */
export function inSeasonOrder(matches: readonly StatsMatch[]): StatsMatch[] {
  return [...matches].sort((a, b) => a.matchNo - b.matchNo);
}

function involves(match: StatsMatch, userId: number): boolean {
  return match.player1Id === userId || match.player2Id === userId;
}

/** One player's side of a match: their kills, the opponent's kills, their hero, and whether they won. */
function sideOf(match: StatsMatch, userId: number) {
  const isP1 = match.player1Id === userId;
  return {
    kills: isP1 ? match.score1 : match.score2,
    deaths: isP1 ? match.score2 : match.score1,
    characterId: isP1 ? match.character1Id : match.character2Id,
    won: match.winnerId === userId,
  };
}

function resultsOf(matches: readonly StatsMatch[], userId: number): boolean[] {
  return inSeasonOrder(matches)
    .filter((x) => involves(x, userId))
    .map((x) => x.winnerId === userId);
}

// ---------------------------------------------------------------- standings

export function playerLine(matches: readonly StatsMatch[], userId: number): PlayerLine {
  let played = 0;
  let wins = 0;
  let kills = 0;
  let deaths = 0;
  for (const match of matches) {
    if (!involves(match, userId)) continue;
    const side = sideOf(match, userId);
    played += 1;
    if (side.won) wins += 1;
    kills += side.kills;
    deaths += side.deaths;
  }
  return { userId, played, wins, losses: played - wins, winRate: played === 0 ? null : wins / played, kills, deaths };
}

/**
 * One line per player, ordered by wins desc, then win % desc.
 * Players with equal wins and win % keep the order of `userIds` (league order).
 */
export function standings(matches: readonly StatsMatch[], userIds: readonly number[]): PlayerLine[] {
  return userIds
    .map((id) => playerLine(matches, id))
    .sort((a, b) => b.wins - a.wins || (b.winRate ?? -1) - (a.winRate ?? -1));
}

/** Top of the standings, if they've played at least one match. */
export function leader(rows: readonly PlayerLine[]): PlayerLine | null {
  const top = rows[0];
  return top && top.played > 0 ? top : null;
}

// ---------------------------------------------------------------- form and streaks

/** Last `count` results, oldest first. */
export function form(matches: readonly StatsMatch[], userId: number, count = 10): Result[] {
  return resultsOf(matches, userId)
    .slice(-count)
    .map((won) => (won ? "W" : "L"));
}

/** Consecutive wins counted back from the player's latest match. */
export function currentStreak(matches: readonly StatsMatch[], userId: number): number {
  const results = resultsOf(matches, userId);
  let count = 0;
  for (let i = results.length - 1; i >= 0 && results[i]; i -= 1) count += 1;
  return count;
}

/** Longest run of consecutive wins at any point in the season. */
export function bestStreak(matches: readonly StatsMatch[], userId: number): number {
  let best = 0;
  let run = 0;
  for (const won of resultsOf(matches, userId)) {
    run = won ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/**
 * Hot streak headline: the highest current streak. Ties go to the player whose last win is
 * more recent. Null when nobody is on a streak.
 */
export function hotStreak(matches: readonly StatsMatch[], userIds: readonly number[]): StreakHolder | null {
  const ordered = inSeasonOrder(matches);
  const lastWinNo = (id: number): number => {
    for (let i = ordered.length - 1; i >= 0; i -= 1) if (ordered[i]!.winnerId === id) return ordered[i]!.matchNo;
    return 0;
  };
  let best: (StreakHolder & { lastWin: number }) | null = null;
  for (const userId of userIds) {
    const count = currentStreak(ordered, userId);
    if (count === 0) continue;
    const lastWin = lastWinNo(userId);
    if (!best || count > best.count || (count === best.count && lastWin > best.lastWin)) best = { userId, count, lastWin };
  }
  return best ? { userId: best.userId, count: best.count } : null;
}

/** Longest win run this season across players. Ties keep `userIds` order. Null when nobody has won. */
export function seasonBestStreak(matches: readonly StatsMatch[], userIds: readonly number[]): StreakHolder | null {
  let best: StreakHolder | null = null;
  for (const userId of userIds) {
    const count = bestStreak(matches, userId);
    if (count > 0 && (!best || count > best.count)) best = { userId, count };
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

/** Every unordered pair of `userIds`, in list order (A before B as listed). */
export function headToHeadPairs(matches: readonly StatsMatch[], userIds: readonly number[]): HeadToHeadRow[] {
  const rows: HeadToHeadRow[] = [];
  userIds.forEach((aId, i) => {
    for (const bId of userIds.slice(i + 1)) rows.push({ aId, bId, ...headToHead(matches, aId, bId) });
  });
  return rows;
}

// ---------------------------------------------------------------- roles

/** Per role: matches and wins for one player. Matches without a role are skipped. */
export function winRateByRole(matches: readonly StatsMatch[], userId: number): Map<string, RoleRecord> {
  const byRole = new Map<string, RoleRecord>();
  for (const match of matches) {
    if (match.role === null || !involves(match, userId)) continue;
    const record = byRole.get(match.role) ?? { played: 0, wins: 0 };
    byRole.set(match.role, {
      played: record.played + 1,
      wins: record.wins + (match.winnerId === userId ? 1 : 0),
    });
  }
  return byRole;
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
    add(match.character1Id, match.winnerId === match.player1Id);
    add(match.character2Id, match.winnerId === match.player2Id);
  }
  return [...tally.values()].sort(byPicksThenName(names)).slice(0, limit);
}

/**
 * The player's most-picked hero, their face on the podium and in their sheet. Ties go to the hero
 * whose role the player has played most (counting the round roles of their matches; a hero with two
 * roles counts its better one), then alphabetical, so the pick is stable. Without `heroRoles` the
 * role step is skipped. Null when they have no known picks.
 */
export function signatureHero(
  matches: readonly StatsMatch[],
  userId: number,
  names: ReadonlyMap<number, string>,
  heroRoles?: ReadonlyMap<number, readonly string[]>,
): { characterId: number; picks: number } | null {
  const picks = new Map<number, number>();
  const rounds = new Map<string, number>();
  for (const match of matches) {
    if (!involves(match, userId)) continue;
    if (match.role) rounds.set(match.role, (rounds.get(match.role) ?? 0) + 1);
    const { characterId } = sideOf(match, userId);
    if (characterId !== null) picks.set(characterId, (picks.get(characterId) ?? 0) + 1);
  }
  const roleScore = (characterId: number): number =>
    Math.max(0, ...(heroRoles?.get(characterId) ?? []).map((role) => rounds.get(role) ?? 0));
  const byName = byPicksThenName(names);
  const ranked = [...picks]
    .map(([characterId, count]) => ({ characterId, picks: count }))
    .sort((x, y) => y.picks - x.picks || roleScore(y.characterId) - roleScore(x.characterId) || byName(x, y));
  return ranked[0] ?? null;
}

/**
 * The hero for a player's face in Stats (user decision 2026-12-12): the one they've won with most
 * this season. Ties: more picks, then the role they play most (round roles of their matches; a
 * two-role hero counts its better one), then alphabetical, so it's stable. With no wins yet it
 * falls through to their most picked. Null when they have no known picks.
 */
export function faceHero(
  matches: readonly StatsMatch[],
  userId: number,
  names: ReadonlyMap<number, string>,
  heroRoles?: ReadonlyMap<number, readonly string[]>,
): { characterId: number; picks: number; wins: number } | null {
  const tally = new Map<number, { picks: number; wins: number }>();
  const rounds = new Map<string, number>();
  for (const match of matches) {
    if (!involves(match, userId)) continue;
    if (match.role) rounds.set(match.role, (rounds.get(match.role) ?? 0) + 1);
    const { characterId, won } = sideOf(match, userId);
    if (characterId === null) continue;
    const row = tally.get(characterId) ?? { picks: 0, wins: 0 };
    tally.set(characterId, { picks: row.picks + 1, wins: row.wins + (won ? 1 : 0) });
  }
  const roleScore = (characterId: number): number =>
    Math.max(0, ...(heroRoles?.get(characterId) ?? []).map((role) => rounds.get(role) ?? 0));
  const byName = byPicksThenName(names);
  const ranked = [...tally]
    .map(([characterId, row]) => ({ characterId, ...row }))
    .sort(
      (x, y) =>
        y.wins - x.wins || y.picks - x.picks || roleScore(y.characterId) - roleScore(x.characterId) || byName(x, y),
    );
  return ranked[0] ?? null;
}

/** Every pick of one player, most picked first (ties alphabetical); wins = picks they won with. */
export function playerHeroes(
  matches: readonly StatsMatch[],
  userId: number,
  names: ReadonlyMap<number, string>,
  limit = 5,
): HeroPicks[] {
  const tally = new Map<number, HeroPicks>();
  for (const match of matches) {
    if (!involves(match, userId)) continue;
    const { characterId, won } = sideOf(match, userId);
    if (characterId === null) continue;
    const row = tally.get(characterId) ?? { characterId, picks: 0, wins: 0 };
    tally.set(characterId, { characterId, picks: row.picks + 1, wins: row.wins + (won ? 1 : 0) });
  }
  return [...tally.values()].sort(byPicksThenName(names)).slice(0, limit);
}

// ---------------------------------------------------------------- net wins

/**
 * Wins minus losses after each of the player's matches, in season order (the "Season so far"
 * line on the player sheet). Empty when they haven't played.
 */
export function netWins(matches: readonly StatsMatch[], userId: number): NetWinsPoint[] {
  let net = 0;
  return inSeasonOrder(matches)
    .filter((match) => involves(match, userId))
    .map((match) => {
      const won = match.winnerId === userId;
      net += won ? 1 : -1;
      return { matchNo: match.matchNo, opponentId: match.player1Id === userId ? match.player2Id : match.player1Id, won, net };
    });
}

/**
 * The season race: for every player, wins minus losses after each league match (index 0 is the
 * start, so every line begins at 0; a player who sat a match out keeps their value). `matchNos[i]`
 * is the match after which `series[id][i + 1]` holds.
 */
export function race(matches: readonly StatsMatch[], userIds: readonly number[]): Race {
  const ordered = inSeasonOrder(matches);
  const net = new Map(userIds.map((id) => [id, 0]));
  const series = new Map(userIds.map((id) => [id, [0]]));
  for (const match of ordered) {
    for (const id of userIds) {
      if (involves(match, id)) net.set(id, net.get(id)! + (match.winnerId === id ? 1 : -1));
      series.get(id)!.push(net.get(id)!);
    }
  }
  return { matchNos: ordered.map((m) => m.matchNo), series };
}

/** Winners of the last `count` meetings between two players, oldest first. */
export function recentMeetings(matches: readonly StatsMatch[], aId: number, bId: number, count = 5): number[] {
  return inSeasonOrder(matches)
    .filter((match) => involves(match, aId) && involves(match, bId))
    .slice(-count)
    .map((match) => match.winnerId);
}
