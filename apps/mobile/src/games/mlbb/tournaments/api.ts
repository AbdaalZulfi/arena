import type { ArenaClient } from '@arena/shared';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { apiMessage } from '@/src/core/apiError';
import { usePollWhenStreamDown } from '@/src/core/league/streamStatus';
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

/**
 * Face-off for a tournament match: who has picked, and both heroes only once both have (hero1/hero2
 * stay null until then), for the game being played (game). A pick is an event on the stream, so the
 * reveal comes by itself; it only polls while the stream is down. Asked again every time a screen opens,
 * since a remembered answer can be the game before's.
 */
export function useFaceOffHeroes(leagueId: number, seriesId: number | null) {
  const api = useApi();
  const poll = usePollWhenStreamDown(4_000);
  return useQuery({
    queryKey: ['mlbb', 'face-off', leagueId, seriesId],
    enabled: seriesId !== null,
    refetchOnMount: 'always',
    refetchInterval: (q) => (q.state.data && q.state.data.hero1 != null && q.state.data.hero2 != null ? false : poll),
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/mlbb/leagues/{leagueId}/series/{seriesId}/face-off', {
        params: { path: { leagueId, seriesId: seriesId! } },
      });
      if (error || !data) throw new Error(apiMessage(error, "Couldn't load this match's heroes."));
      return data;
    },
  });
}

/**
 * A player's private hand for a series: your own, or (admin) a player's without a login. hand null:
 * not yours; code says why (OPPONENT_HAND: you play them, so Arena picks for them, blind).
 */
export function useHand(leagueId: number, seriesId: number | null, playerId: number | null, enabled: boolean) {
  const api = useApi();
  const { me } = useSession();
  return useQuery({
    queryKey: ['mlbb', 'hand', leagueId, seriesId, playerId, me?.id ?? null],
    enabled: enabled && seriesId !== null && playerId !== null && !!me,
    queryFn: async () => {
      const { data, error, response } = await api.GET('/v1/mlbb/leagues/{leagueId}/series/{seriesId}/hand', {
        params: { path: { leagueId, seriesId: seriesId! }, query: playerId === me?.id ? {} : { player: playerId! } },
      });
      if (!response.ok || !data) return { hand: null, code: (error as { error?: { code?: string } } | undefined)?.error?.code ?? null };
      return { hand: data, code: null };
    },
  });
}

/** Picks a hero of the hand (playerId only when the admin picks for a player without a login). */
export function usePickHero(leagueId: number) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { me } = useSession();
  return useCallback(
    /** heroId null: Arena picks blind for that player (the admin, for their own opponent without a login). */
    async (seriesId: number, heroId: number | null, playerId: number): Promise<string | null> => {
      const r = await api.POST('/v1/mlbb/leagues/{leagueId}/series/{seriesId}/hand/pick', {
        params: { path: { leagueId, seriesId } },
        body: { ...(heroId !== null ? { heroId } : {}), ...(playerId !== me?.id ? { playerId } : {}) },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['mlbb', 'hand', leagueId, seriesId] }),
        queryClient.invalidateQueries({ queryKey: ['mlbb', 'face-off', leagueId, seriesId] }),
        queryClient.invalidateQueries({ queryKey: ['mlbb', 'picks', leagueId] }),
      ]);
      return r.response.ok ? null : apiMessage(r.error, "Couldn't pick the hero.");
    },
    [api, leagueId, me?.id, queryClient],
  );
}

type Picks = Record<number, [boolean, boolean]>;

const picksQuery = (api: ReturnType<typeof useApi>, leagueId: number, tournamentId: number | null) => ({
  queryKey: ['mlbb', 'picks', leagueId, tournamentId],
  enabled: tournamentId !== null,
  queryFn: async (): Promise<Picks> => {
    const { data, error } = await api.GET('/v1/mlbb/leagues/{leagueId}/tournaments/{tournamentId}/picks', {
      params: { path: { leagueId, tournamentId: tournamentId! } },
    });
    if (error || !data) throw new Error('Could not load the picks');
    return Object.fromEntries(data.map((p) => [p.seriesId, [p.player1Picked, p.player2Picked] as [boolean, boolean]]));
  },
});

/** Who has picked in each series of a tournament (booleans only), by series id. */
export function useSeriesPicks(leagueId: number, tournamentId: number | null): Picks | undefined {
  const api = useApi();
  return useQuery(picksQuery(api, leagueId, tournamentId)).data;
}

/** The same for several tournaments at once (every live one: a Challenge can be live beside the tournament), in one list by series id. */
export function usePicksOf(leagueId: number, tournamentIds: number[]): Picks {
  const api = useApi();
  return useQueries({
    queries: tournamentIds.map((id) => picksQuery(api, leagueId, id)),
    combine: (results) => Object.assign({}, ...results.map((r) => r.data ?? {})) as Picks,
  });
}
