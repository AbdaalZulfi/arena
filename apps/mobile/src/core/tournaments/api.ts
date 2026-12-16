import type { components } from '@arena/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { apiMessage } from '@/src/core/apiError';
import { useApi } from '@/src/core/session/SessionProvider';

export type Tournament = components['schemas']['TournamentDto'];
export type TitleHold = components['schemas']['TitleHoldDto'];
export type TournamentAction = 'join' | 'leave' | 'start' | 'cancel';

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' });

/** "Fri 2 Jan, 20:00". */
export function when(iso: string): string {
  const d = new Date(iso);
  return `${dateFormat.format(d)}, ${timeFormat.format(d)}`;
}

/** "Dec 2026". */
export function month(iso: string): string {
  return monthFormat.format(new Date(iso));
}

export function isOpen(t: Tournament): boolean {
  return t.status === 'announced' || t.status === 'live';
}

/** Players can still join or leave: announced and before the join-by time. */
export function entriesOpen(t: Tournament, now: number = Date.now()): boolean {
  return t.status === 'announced' && now <= new Date(t.joinBy).getTime();
}

/** A league's tournaments, newest first (PLAN.md 3.9). Live updates refresh it (the key holds the league id). */
export function useTournaments(leagueId: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['tournaments', leagueId],
    enabled: leagueId !== null,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/leagues/{leagueId}/tournaments', { params: { path: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load the tournaments');
      return data;
    },
  });
}

/** Every hold of every title in the league, current holders first. */
export function useTitleHolds(leagueId: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['titles', leagueId],
    enabled: leagueId !== null,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/leagues/{leagueId}/titles', { params: { path: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load the titles');
      return data;
    },
  });
}

/** Join, leave, start or cancel; resolves to an error message, or null when it worked. */
export function useTournamentAction(leagueId: number) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    async (id: number, action: TournamentAction): Promise<string | null> => {
      const path = { params: { path: { leagueId, id } } };
      const result =
        action === 'join'
          ? await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/join', path)
          : action === 'leave'
            ? await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/leave', path)
            : action === 'start'
              ? await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/start', path)
              : await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/cancel', path);
      await queryClient.invalidateQueries({ queryKey: ['tournaments', leagueId] });
      return result.response.ok ? null : apiMessage(result.error, "Couldn't reach Arena. Try again.");
    },
    [api, leagueId, queryClient],
  );
}

export type Series = Tournament['series'][number];

export const FORMAT_NAMES: Record<string, string> = { round_robin: 'Round robin', climb: 'The Climb' };

/** A series that can be played now: the tournament is live, both players are known and it isn't won. */
export function playable(t: Tournament, s: Series): boolean {
  return t.status === 'live' && s.player1Id != null && s.player2Id != null && s.winnerId == null;
}

/** The series to play next: the first playable one, or the first one with this player in it. */
export function nextSeries(t: Tournament, userId: number | null = null): Series | null {
  const open = t.series.filter((s) => playable(t, s));
  if (userId !== null) {
    const mine = open.find((s) => s.player1Id === userId || s.player2Id === userId);
    if (mine) return mine;
  }
  return open[0] ?? null;
}

export interface TableRow {
  userId: number;
  wins: number;
  losses: number;
  /** Points for and against (MLBB: kills). */
  scored: number;
  conceded: number;
}

/** A player's score minus the other's in a series. */
const marginOf = (s: Series, id: number) => (s.player1Id === id ? 1 : -1) * ((s.score1 ?? 0) - (s.score2 ?? 0)); // ?? 0: saved by an older version
const other = (s: Series, id: number) => (s.player1Id === id ? s.player2Id! : s.player1Id!);
const decidedIn = (t: Tournament, stages: string[]) =>
  t.series.filter((s) => stages.includes(s.stage) && s.winnerId != null && s.player1Id != null && s.player2Id != null);

/** The ladder's seeds, first to last, once the qualifier has settled them; null before that. */
function ladderSeeds(t: Tournament): number[] | null {
  const rungs = t.series.filter((s) => s.stage === 'climb');
  if (rungs.length === 0 || !t.series.some((s) => s.stage === 'qualifier')) return null;
  const seeds = [...[...rungs].reverse().map((s) => s.player2Id), rungs[0]!.player1Id];
  return seeds.every((id) => id != null) ? (seeds as number[]) : null;
}

/**
 * A stage's table in the server's order (Bracket.standings, PLAN.md 3.9): most wins, then wins against
 * the others on the same wins, then kills: the margin in the games between those still level, then over
 * the stage; who joined first is the last resort. Once the ladder is drawn, its seeds are the order.
 */
export function table(t: Tournament, stages: string[]): TableRow[] {
  const rows = new Map<number, TableRow>(t.entries.map((e) => [e.userId, { userId: e.userId, wins: 0, losses: 0, scored: 0, conceded: 0 }]));
  const decided = decidedIn(t, stages);
  for (const s of decided) {
    const loser = other(s, s.winnerId!);
    rows.get(s.winnerId!)!.wins += 1;
    rows.get(loser)!.losses += 1;
    const [one, two] = [rows.get(s.player1Id!)!, rows.get(s.player2Id!)!];
    const [score1, score2] = [s.score1 ?? 0, s.score2 ?? 0];
    one.scored += score1;
    one.conceded += score2;
    two.scored += score2;
    two.conceded += score1;
  }
  const h2h = headToHeads(t, decided, rows);
  const level = (a: number, b: number) => rows.get(a)!.wins === rows.get(b)!.wins && h2h.get(a) === h2h.get(b);
  const tiedMargin = (id: number) =>
    decided.filter((s) => (s.player1Id === id || s.player2Id === id) && level(id, other(s, id))).reduce((sum, s) => sum + marginOf(s, id), 0);
  const order = new Map(t.entries.map((e, i) => [e.userId, i]));
  const seeds = stages.includes('qualifier') ? ladderSeeds(t) : null;
  // Seeds first, in their order; whoever missed the ladder after them.
  const seedOf = (id: number) => (!seeds ? 0 : seeds.includes(id) ? seeds.indexOf(id) : seeds.length);
  return [...rows.values()].sort(
    (a, b) =>
      seedOf(a.userId) - seedOf(b.userId) ||
      b.wins - a.wins ||
      h2h.get(b.userId)! - h2h.get(a.userId)! ||
      tiedMargin(b.userId) - tiedMargin(a.userId) ||
      b.scored - b.conceded - (a.scored - a.conceded) ||
      order.get(a.userId)! - order.get(b.userId)!,
  );
}

/** Each player's wins against the others on the same number of wins. */
function headToHeads(t: Tournament, decided: Series[], rows: Map<number, TableRow>): Map<number, number> {
  return new Map(
    t.entries.map(({ userId: id }) => [
      id,
      decided.filter((s) => s.winnerId === id && rows.get(other(s, id))?.wins === rows.get(id)!.wins).length,
    ]),
  );
}

/** The first players in the table who are level on wins and head to head, once all of them have played. */
export function levelPlayers(t: Tournament, stage: string, rows: TableRow[]): TableRow[] | null {
  const decided = decidedIn(t, [stage]);
  const h2h = headToHeads(t, decided, new Map(rows.map((r) => [r.userId, r])));
  for (const r of rows) {
    const group = rows.filter((x) => x.wins === r.wins && h2h.get(x.userId) === h2h.get(r.userId));
    if (group.length > 1 && group.every((x) => x.wins + x.losses > 0)) return group;
  }
  return null;
}

/** One side of a ladder match as things stand. */
export interface Place {
  label: string;
  /** The player, or the two who could still get here. */
  ids: number[];
  /** Where they come in from: "1st", or "1st now" while the qualifier is still on. */
  tag: string | null;
  /** It's settled that this player is in this match. */
  firm: boolean;
}

/**
 * Both sides of a ladder match, always as real players when it can say (user decision 2026-12-16): who's
 * in it; while the qualifier is on, whoever holds that place right now; for a rung's winner, the two who
 * could be. Only before the first result does it say "3rd place". It follows every result.
 */
export function ladderPlaces(t: Tournament, s: Series, nameOf: (id: number | null | undefined) => string): [Place, Place] {
  const rungs = t.series.filter((x) => x.stage === 'climb');
  const j = rungs.findIndex((x) => x.id === s.id);
  const seats = rungs.length + 1;
  const qualifier = t.series.some((x) => x.stage === 'qualifier');
  const standing = qualifier ? table(t, ['qualifier']) : [];
  const started = t.series.some((x) => x.stage === 'qualifier' && x.winnerId != null);
  const seat = (n: number, id: number | null | undefined): Place => {
    if (id != null) return { label: nameOf(id), ids: [id], tag: qualifier ? ordinal(n) : null, firm: true };
    const holder = started ? standing[n - 1] : undefined;
    return holder ? { label: nameOf(holder.userId), ids: [holder.userId], tag: `${ordinal(n)} now`, firm: false } : { label: `${ordinal(n)} place`, ids: [], tag: null, firm: false };
  };
  const upper = seat(seats - 1 - j, s.player2Id);
  if (j <= 0) return [seat(seats, s.player1Id), upper];
  if (s.player1Id != null) return [{ label: nameOf(s.player1Id), ids: [s.player1Id], tag: null, firm: true }, upper];
  // The rung below decides who climbs. From the second rung up, that's too many names for one line.
  const below = rungs[j - 1]!;
  const pair = j === 1 || below.player1Id != null ? ladderPlaces(t, below, nameOf) : null;
  const named = pair && (pair[0].firm || pair[0].tag !== null);
  return [{ label: named ? `${pair[0].label} or ${pair[1].label}` : `Rung ${j} winner`, ids: named ? [...pair[0].ids, ...pair[1].ids] : [], tag: null, firm: false }, upper];
}

const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

/** Who plays in each slot, or who will: "3rd place", "Rung 1 winner" (matches TournamentEngine.progress). */
export function placeholders(t: Tournament, s: Series, nameOf: (id: number | null | undefined) => string): { a: string; b: string } {
  const named = (id: number | null | undefined, fallback: string) => (id != null ? nameOf(id) : fallback);
  if (s.stage !== 'climb') return { a: named(s.player1Id, 'To come'), b: named(s.player2Id, 'To come') };
  const rungs = t.series.filter((x) => x.stage === 'climb');
  const j = rungs.findIndex((x) => x.id === s.id);
  const k = rungs.length + 1; // seeds on the ladder
  return {
    a: named(s.player1Id, j === 0 ? `${ordinal(k)} place` : `Rung ${j} winner`),
    b: named(s.player2Id, `${ordinal(k - 1 - j)} place`),
  };
}

/** Where a series sits: "Round 2", "Qualifier round 1", "Rung 1", "The final", "Decider". */
export function seriesLabel(t: Tournament, s: Series): string {
  if (s.stage === 'decider') return 'Decider';
  if (s.stage === 'climb') {
    const rungs = t.series.filter((x) => x.stage === 'climb');
    const n = rungs.findIndex((x) => x.id === s.id) + 1;
    return n === rungs.length ? 'The final' : `Rung ${n}`;
  }
  const rounds = [...new Set(t.series.filter((x) => x.stage === s.stage).map((x) => x.round))];
  const n = rounds.indexOf(s.round) + 1;
  return s.stage === 'qualifier' ? `Qualifier round ${n}` : `Round ${n}`;
}
