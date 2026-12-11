import { useQuery } from '@tanstack/react-query';

import { useApi } from '@/src/core/session/SessionProvider';

/** A league's members, seasons and game (GET /v1/leagues/:id), for the core admin groups. */
export function useLeagueCore(leagueId: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['league', leagueId],
    enabled: leagueId !== null,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/leagues/{leagueId}', { params: { path: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load the league');
      return data;
    },
  });
}

/** Moves item i one step up (-1) or down (+1); returns a new array. */
export function moved<T>(list: T[], i: number, by: -1 | 1): T[] {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}
