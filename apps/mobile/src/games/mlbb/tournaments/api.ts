import type { ArenaClient } from '@arena/shared';
import { useQuery } from '@tanstack/react-query';

import { apiMessage } from '@/src/core/apiError';
import { useApi } from '@/src/core/session/SessionProvider';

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

/** The heroes Arena dealt the two players of a tournament match (Face-off is the reveal). */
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
