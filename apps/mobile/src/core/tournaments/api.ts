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
}

/**
 * Wins and losses from the decided series of these stages, in the server's order (PLAN.md 3.9): most
 * wins, then wins against the others on the same wins, then who joined first.
 */
export function table(t: Tournament, stages: string[]): TableRow[] {
  const rows = new Map<number, TableRow>(t.entries.map((e) => [e.userId, { userId: e.userId, wins: 0, losses: 0 }]));
  const decided = t.series.filter((s) => stages.includes(s.stage) && s.winnerId != null && s.player1Id != null && s.player2Id != null);
  for (const s of decided) {
    const loser = s.winnerId === s.player1Id ? s.player2Id! : s.player1Id!;
    rows.get(s.winnerId!)!.wins += 1;
    rows.get(loser)!.losses += 1;
  }
  const h2h = (id: number) =>
    decided.filter((s) => {
      if (s.winnerId !== id) return false;
      const other = s.player1Id === id ? s.player2Id! : s.player1Id!;
      return rows.get(other)?.wins === rows.get(id)!.wins;
    }).length;
  const order = new Map(t.entries.map((e, i) => [e.userId, i]));
  return [...rows.values()].sort(
    (a, b) => b.wins - a.wins || h2h(b.userId) - h2h(a.userId) || order.get(a.userId)! - order.get(b.userId)!,
  );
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
