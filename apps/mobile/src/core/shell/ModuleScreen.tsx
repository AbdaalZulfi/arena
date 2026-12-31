import { useRouter } from 'expo-router';
import { Gamepad2, Trophy } from 'lucide-react-native';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { SlotOwnerContext } from '@/src/core/shell/HeaderSlot';
import { useSession } from '@/src/core/session/SessionProvider';
import { gameModules } from '@/src/games/registry';
import { StateView } from '@/src/ui/StateView';

/** The tab each module screen is shown in, by its route's name. */
const TAB = { Play: 'index', Stats: 'stats', History: 'history' } as const;

/** Renders the current league's game module screen for a tab (PLAN.md 1.1). */
export function ModuleScreen({ screen }: { screen: 'Play' | 'Stats' | 'History' }) {
  const { current, loading } = useLeague();
  const router = useRouter();
  const { me } = useSession();
  const isAdmin = me?.role === 'ADMIN';
  if (loading) return <StateView loading />;
  if (!current)
    return (
      <StateView
        icon={Trophy}
        title="No leagues yet"
        message={isAdmin ? 'Create one in Settings.' : 'The admin creates leagues.'}
        action={isAdmin ? { label: 'Open Settings', onPress: () => router.navigate('/settings') } : undefined}
      />
    );
  const module = gameModules[current.gameId];
  if (!module) return <StateView icon={Gamepad2} title="This game isn't in this version yet" message="Update Arena to play it." />;
  const Screen = module[screen];
  return (
    <SlotOwnerContext.Provider value={TAB[screen]}>
      <Screen key={current.id} leagueId={current.id} />
    </SlotOwnerContext.Provider>
  );
}
