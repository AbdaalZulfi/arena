import type { ComponentType } from 'react';

import { FaceOffScreen } from '@/src/games/mlbb/screens/FaceOffScreen';
import { HistoryScreen } from '@/src/games/mlbb/screens/HistoryScreen';
import { PlayScreen } from '@/src/games/mlbb/screens/PlayScreen';
import { StatsScreen } from '@/src/games/mlbb/screens/StatsScreen';
import { MlbbSettings } from '@/src/games/mlbb/settings/MlbbSettings';

export interface ModuleScreenProps {
  leagueId: number;
}

/** Route params for a module's match-entry screen, as strings (from the URL). */
export interface FaceOffProps extends ModuleScreenProps {
  params: Record<string, string | undefined>;
}

/** A game module's groups on the core Settings screen (its admin groups and its data export). */
export interface ModuleSettingsProps extends ModuleScreenProps {
  isAdmin: boolean;
}

/** A game module's screens (PLAN.md 1.1). The core shell picks them by the league's gameId. */
export interface GameModuleScreens {
  Play: ComponentType<ModuleScreenProps>;
  Stats: ComponentType<ModuleScreenProps>;
  History: ComponentType<ModuleScreenProps>;
  /** Where a drawn match is played and saved (MLBB: Face-off). */
  FaceOff: ComponentType<FaceOffProps>;
  /** Module groups on Settings (MLBB: roles, hero sync, CSV export). */
  Settings?: ComponentType<ModuleSettingsProps>;
}

export const gameModules: Record<string, GameModuleScreens> = {
  mlbb: { Play: PlayScreen, Stats: StatsScreen, History: HistoryScreen, FaceOff: FaceOffScreen, Settings: MlbbSettings },
};
