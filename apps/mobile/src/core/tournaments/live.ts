import { useMatchesOn } from '@/src/core/tournaments/api';
import { gameModules } from '@/src/games/registry';

const useNone = (_leagueId: number): number[] => [];

/**
 * The tournament matches being played right now, by series id: a player is at the match (core), or its
 * game has started (the game module's own word for it; MLBB: Start was tapped). Marked wherever a match is
 * listed, and anyone can open one to watch.
 */
export function useSeriesOn(leagueId: number, gameId: string | undefined): number[] {
  const started = ((gameId ? gameModules[gameId]?.tournamentSeries?.useLive : undefined) ?? useNone)(leagueId);
  const at = useMatchesOn(leagueId).data ?? [];
  return [...new Set([...started, ...at.map((m) => m.seriesId)])];
}
