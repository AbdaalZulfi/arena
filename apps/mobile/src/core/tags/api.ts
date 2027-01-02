import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { apiMessage } from '@/src/core/apiError';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { EMBLEMS, type Rarity } from '@/src/core/tags/Tag';
import { useToast } from '@/src/ui/Toast';

export interface WornTag {
  key: string;
  name: string;
  rarity: Rarity;
}

/** The tag somebody wears in the league you're looking at. None for one this version of the app has no emblem of. */
export function useWorn(userId: number | undefined): WornTag | undefined {
  const { current } = useLeague();
  const core = useLeagueCore(current?.id ?? null);
  const tag = userId === undefined ? undefined : core.data?.members.find((m) => m.userId === userId)?.tag;
  return tag && EMBLEMS[tag.key] ? { ...tag, rarity: tag.rarity as Rarity } : undefined;
}

/** Every tag of the league, the hardest first, with how far everyone has got. */
export function useTags(leagueId: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['league', leagueId, 'tags'],
    enabled: leagueId !== null,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/leagues/{leagueId}/tags', { params: { path: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load the tags');
      return data.filter((t) => EMBLEMS[t.key]).map((t) => ({ ...t, rarity: t.rarity as Rarity }));
    },
  });
}

/** Wear a tag you have, or none (null). */
export function useWearTag(leagueId: number | null): (key: string | null) => void {
  const { me } = useSession();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const wear = async (key: string | null) => {
    if (leagueId === null || !me) return;
    const { error, response } = await api.PUT('/v1/leagues/{leagueId}/me/tag', { params: { path: { leagueId } }, body: { key } });
    if (!response.ok) return toast.show({ message: apiMessage(error, "Couldn't change your tag.") });
    await queryClient.invalidateQueries({ queryKey: ['league', leagueId], exact: true });
  };
  return (key) => void wear(key).catch(() => toast.show({ message: "Couldn't change your tag." }));
}
