import { useLocalSearchParams } from 'expo-router';

import { WithNav } from '@/src/core/shell/SideNav';
import { TournamentScreen } from '@/src/core/tournaments/TournamentScreen';

export default function TournamentRoute() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  return (
    <WithNav tab="events">
      <TournamentScreen id={Number(id)} startOn={tab === 'bracket' ? 'bracket' : tab === 'rounds' ? 'rounds' : 'overview'} />
    </WithNav>
  );
}
