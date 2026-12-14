import type { ArenaClient } from '@arena/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { apiMessage } from '@/src/core/apiError';
import { useApi, useSession } from '@/src/core/session/SessionProvider';

/** A tournament's banned heroes (public). */
export function useBans(leagueId: number, tournamentId: number) {
  const api = useApi();
  return useQuery({
    queryKey: ['mlbb', 'bans', leagueId, tournamentId],
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/mlbb/leagues/{leagueId}/tournaments/{tournamentId}/bans', {
        params: { path: { leagueId, tournamentId } },
      });
      if (error || !data) throw new Error('Could not load the bans');
      return data.heroIds;
    },
  });
}

/** Saves a tournament's bans (admin, before it starts); resolves to an error message or null. */
export async function saveBans(client: ArenaClient, leagueId: number, tournamentId: number, heroIds: number[]): Promise<string | null> {
  const r = await client.PUT('/v1/mlbb/leagues/{leagueId}/tournaments/{tournamentId}/bans', {
    params: { path: { leagueId, tournamentId } },
    body: { heroIds },
  });
  return r.response.ok ? null : apiMessage(r.error, "Couldn't save the bans.");
}

/** The signed-in player's private hand for a series (null when it isn't theirs or they're signed out). */
export function useMyHand(leagueId: number, seriesId: number | null) {
  const api = useApi();
  const { me } = useSession();
  return useQuery({
    queryKey: ['mlbb', 'hand', leagueId, seriesId, me?.id ?? null],
    enabled: seriesId !== null && !!me,
    queryFn: async () => {
      const { data, response } = await api.GET('/v1/mlbb/leagues/{leagueId}/series/{seriesId}/hand', {
        params: { path: { leagueId, seriesId: seriesId! } },
      });
      if (!response.ok || !data) return null;
      return data;
    },
  });
}

export function useLockHero(leagueId: number) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    async (seriesId: number, heroId: number): Promise<string | null> => {
      const r = await api.POST('/v1/mlbb/leagues/{leagueId}/series/{seriesId}/hand/lock', {
        params: { path: { leagueId, seriesId } },
        body: { heroId },
      });
      await queryClient.invalidateQueries({ queryKey: ['mlbb', 'hand', leagueId, seriesId] });
      return r.response.ok ? null : apiMessage(r.error, "Couldn't lock the hero.");
    },
    [api, leagueId, queryClient],
  );
}

/** Both hands for Face-off, and both locked heroes once both players have locked. */
export function useFaceOffHeroes(leagueId: number, seriesId: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['mlbb', 'face-off', leagueId, seriesId],
    enabled: seriesId !== null,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/mlbb/leagues/{leagueId}/series/{seriesId}/face-off', {
        params: { path: { leagueId, seriesId: seriesId! } },
      });
      if (error || !data) throw new Error(apiMessage(error, "Couldn't load this match's heroes."));
      return data;
    },
  });
}
