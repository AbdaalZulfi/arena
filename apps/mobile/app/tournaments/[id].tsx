import { useLocalSearchParams } from 'expo-router';

import { TournamentScreen } from '@/src/core/tournaments/TournamentScreen';

export default function TournamentRoute() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  return <TournamentScreen id={Number(id)} startOn={tab === 'bracket' ? 'bracket' : 'overview'} />;
}
