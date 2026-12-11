import type { components } from '@arena/shared';
import { useQuery } from '@tanstack/react-query';

import { useApi } from '@/src/core/session/SessionProvider';

export type MlbbBootstrap = components['schemas']['BootstrapDto'];

/** Everything the MLBB screens need for one league (GET /v1/mlbb/leagues/:id/bootstrap). */
export function useMlbbBootstrap(leagueId: number) {
  const api = useApi();
  return useQuery({
    queryKey: ['mlbb', 'bootstrap', leagueId],
    queryFn: async (): Promise<MlbbBootstrap> => {
      const { data, error } = await api.GET('/v1/mlbb/leagues/{leagueId}/bootstrap', {
        params: { path: { leagueId } },
      });
      if (error || !data) throw new Error('Could not load the league');
      return data;
    },
  });
}

export type MlbbMatch = MlbbBootstrap['matches'][number];

/**
 * A season's matches: the current season comes from the bootstrap; an ended one is fetched
 * (GET /v1/mlbb/leagues/:id/seasons/:seasonId/matches) and cached like everything else.
 */
export function useSeasonMatches(leagueId: number, boot: MlbbBootstrap | undefined, seasonId: number | null) {
  const api = useApi();
  const isCurrent = !!boot && (seasonId === null || seasonId === boot.core.season?.id);
  const past = useQuery({
    queryKey: ['mlbb', 'season', leagueId, seasonId],
    enabled: !!boot && !isCurrent && seasonId !== null,
    queryFn: async (): Promise<MlbbMatch[]> => {
      const { data, error } = await api.GET('/v1/mlbb/leagues/{leagueId}/seasons/{seasonId}/matches', {
        params: { path: { leagueId, seasonId: seasonId! } },
      });
      if (error || !data) throw new Error('Could not load that season');
      return data;
    },
  });
  if (!boot) return { matches: undefined, loading: true };
  if (isCurrent) return { matches: boot.matches, loading: false };
  return { matches: past.data, loading: past.isPending };
}
