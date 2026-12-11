import { useLeague } from '@/src/core/league/LeagueProvider';
import { gameModules, type GameModuleScreens } from '@/src/games/registry';
import { StateView } from '@/src/ui/StateView';

/** Renders the current league's game module screen for a tab (PLAN.md 1.1). */
export function ModuleScreen({ screen }: { screen: Exclude<keyof GameModuleScreens, 'FaceOff'> }) {
  const { current, loading } = useLeague();
  if (loading) return <StateView loading />;
  if (!current) return <StateView message="No leagues yet. The admin creates one in Settings." />;
  const module = gameModules[current.gameId];
  if (!module) return <StateView message="This game isn't supported in this version of the app yet." />;
  const Screen = module[screen];
  return <Screen key={current.id} leagueId={current.id} />;
}
