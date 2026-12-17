import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { gameModules } from '@/src/games/registry';
import { StateView } from '@/src/ui/StateView';

/** Your season, once it's over (the league's game module draws it). */
export default function RecapRoute() {
  const { seasonId } = useLocalSearchParams<{ seasonId: string }>();
  const router = useRouter();
  const { me } = useSession();
  const { current, loading } = useLeague();
  const Recap = current ? gameModules[current.gameId]?.SeasonRecap : undefined;
  if (loading) return <StateView loading />;
  if (!me || !current || !Recap || !Number(seasonId)) return <Redirect href="/" />;
  return (
    <Recap leagueId={current.id} seasonId={Number(seasonId)} userId={me.id} onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
  );
}
