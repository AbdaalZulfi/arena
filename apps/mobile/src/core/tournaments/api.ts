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
