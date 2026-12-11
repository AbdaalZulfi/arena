/**
 * The fields of a match the stats need (PLAN.md 3.5). Pass only live matches of one season
 * (no soft-deleted rows). Order doesn't matter: every function sorts by matchNo itself.
 */
export interface StatsMatch {
  matchNo: number;
  /** Round role drawn by the wheel. Null for old or connector imports. */
  role: string | null;
  person1Id: number;
  /** Null when unknown (old imports). */
  character1Id: number | null;
  person2Id: number;
  character2Id: number | null;
  /** Recorded winner. Never derived from the scores. */
  winnerId: number;
  /** Kills for MLBB. */
  score1: number;
  score2: number;
}

export type Result = "W" | "L";

export interface PlayerLine {
  personId: number;
  played: number;
  wins: number;
  losses: number;
  /** wins / played as a fraction (0..1); null when played = 0. Format with formatWinPct. */
  winRate: number | null;
  kills: number;
  deaths: number;
}

export interface HeadToHead {
  /** Wins of A over B. */
  aWins: number;
  /** Wins of B over A. */
  bWins: number;
  played: number;
}

export interface HeadToHeadRow extends HeadToHead {
  aId: number;
  bId: number;
}

export interface RoleRecord {
  played: number;
  wins: number;
}

export interface StreakHolder {
  personId: number;
  count: number;
}

export interface HeroPicks {
  characterId: number;
  picks: number;
  /** Picks where that side won. */
  wins: number;
}

export interface RaceLine {
  personId: number;
  /** points[i] = cumulative wins after match i; points[0] = 0, length = matches + 1. */
  points: number[];
}
