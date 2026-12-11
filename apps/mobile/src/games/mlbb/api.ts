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
