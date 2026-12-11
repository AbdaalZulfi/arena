import { useLocalSearchParams } from 'expo-router';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { gameModules } from '@/src/games/registry';
import { StateView } from '@/src/ui/StateView';

/** The current league's match-entry screen (MLBB: Face-off), opened from Play after a spin. */
export default function FaceOffRoute() {
  const params = useLocalSearchParams<Record<string, string>>();
  const { leagues } = useLeague();
  const leagueId = Number(params.leagueId);
  const league = leagues.find((l) => l.id === leagueId);
  if (!league) return <StateView loading />;
  const module = gameModules[league.gameId];
  if (!module) return <StateView message="This game isn't supported in this version of the app yet." />;
  const Screen = module.FaceOff;
  return <Screen leagueId={leagueId} params={params} />;
}
