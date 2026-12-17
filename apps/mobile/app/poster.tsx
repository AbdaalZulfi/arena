import { Redirect, useRouter } from 'expo-router';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { gameModules } from '@/src/games/registry';
import { StateView } from '@/src/ui/StateView';

/** Your poster for the season being played, to share (the league's game module draws it). */
export default function PosterRoute() {
  const router = useRouter();
  const { me } = useSession();
  const { current, loading } = useLeague();
  const Poster = current ? gameModules[current.gameId]?.SeasonPoster : undefined;
  if (loading) return <StateView loading />;
  if (!me || !current || !Poster) return <Redirect href="/" />;
  return <Poster leagueId={current.id} userId={me.id} onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}
