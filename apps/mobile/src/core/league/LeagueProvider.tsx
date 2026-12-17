import type { components } from '@arena/shared';
import { useQuery } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import { useApi } from '@/src/core/session/SessionProvider';
import { useLeagueEvents } from '@/src/core/league/useLeagueEvents';
import { kv } from '@/src/core/storage/kv';

type League = components['schemas']['LeagueDto'];

const KEY = 'arena.leagueId';

interface LeagueContextValue {
  leagues: League[];
  /** The league every tab works on; null while loading or when there are none. */
  current: League | null;
  select: (leagueId: number) => void;
  loading: boolean;
}

const LeagueContext = createContext<LeagueContextValue | null>(null);

/** The current league, remembered on this phone (PLAN.md 1.1 app shape). */
export function LeagueProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const [chosen, setChosen] = useState<number | null>(() => {
    const saved = kv.getString(KEY);
    return saved ? Number(saved) : null;
  });

  const query = useQuery({
    queryKey: ['leagues'],
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/leagues');
      if (error || !data) throw new Error('Could not load leagues');
      return data;
    },
  });

  const select = useCallback((leagueId: number) => {
    kv.set(KEY, String(leagueId));
    setChosen(leagueId);
  }, []);

  const value = useMemo<LeagueContextValue>(() => {
    const leagues = query.data ?? [];
    const current = leagues.find((l) => l.id === chosen) ?? leagues[0] ?? null;
    return { leagues, current, select, loading: query.isPending };
  }, [query.data, query.isPending, chosen, select]);

  // Live updates for the league on screen (other phones' saves appear without a reload).
  useLeagueEvents(value.current?.id ?? null, value.current?.gameId ?? null);

  return <LeagueContext.Provider value={value}>{children}</LeagueContext.Provider>;
}

export function useLeague(): LeagueContextValue {
  const value = useContext(LeagueContext);
  if (!value) throw new Error('useLeague outside LeagueProvider');
  return value;
}
