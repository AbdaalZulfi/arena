import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState, type ReactElement } from 'react';
import { RefreshControl, type RefreshControlProps } from 'react-native';

import { leagueKeys } from '@/src/core/league/useLeagueEvents';
import { colors } from '@/src/theme/tokens';

/**
 * Pull to refresh for a page of a league (owner 2026-12-19: on Events, the Hall of Fame, History and Stats):
 * everything of the league is asked for again, and the spinner stays until what's on screen is back. Give
 * the result to a ScrollView's or list's `refreshControl`.
 */
export function useLeagueRefresh(leagueId: number | null, gameId: string | null | undefined): ReactElement<RefreshControlProps> {
  const client = useQueryClient();
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const refresh = useCallback(async () => {
    if (leagueId == null) return;
    setRefreshing(true);
    try {
      await Promise.all(leagueKeys(leagueId, gameId).map((queryKey) => client.invalidateQueries({ queryKey })));
    } finally {
      setRefreshing(false);
    }
  }, [client, leagueId, gameId]);
  return <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.textMuted} colors={[colors.text]} progressBackgroundColor={colors.surfaceRaised} />;
}
