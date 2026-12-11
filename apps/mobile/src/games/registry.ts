import type { ComponentType } from 'react';

import { HistoryScreen } from '@/src/games/mlbb/screens/HistoryScreen';
import { PlayScreen } from '@/src/games/mlbb/screens/PlayScreen';
import { StatsScreen } from '@/src/games/mlbb/screens/StatsScreen';

export interface ModuleScreenProps {
  leagueId: number;
}

/** A game module's screens (PLAN.md 1.1). The core shell picks them by the league's gameId. */
export interface GameModuleScreens {
  Play: ComponentType<ModuleScreenProps>;
  Stats: ComponentType<ModuleScreenProps>;
  History: ComponentType<ModuleScreenProps>;
}

export const gameModules: Record<string, GameModuleScreens> = {
  mlbb: { Play: PlayScreen, Stats: StatsScreen, History: HistoryScreen },
};
