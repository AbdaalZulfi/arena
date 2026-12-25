import { useLocalSearchParams } from 'expo-router';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { WithNav } from '@/src/core/shell/SideNav';
import { gameModules } from '@/src/games/registry';
import { StateView } from '@/src/ui/StateView';

/** The current league's game guide (MLBB: heroes, items and emblems), a page over Play. */
export function ModuleGuide() {
  const { path, ...params } = useLocalSearchParams<{ path?: string[] } & Record<string, string>>();
  const { current } = useLeague();
  if (!current) return <StateView loading />;
  const Screen = gameModules[current.gameId]?.Guide;
  if (!Screen) return <StateView message="This game has no guide in this version of the app yet." />;
  return (
    <WithNav tab="index">
      <Screen leagueId={current.id} path={Array.isArray(path) ? path : path ? [path] : []} params={params} />
    </WithNav>
  );
}
