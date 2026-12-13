import { useLocalSearchParams } from 'expo-router';

import { TournamentScreen } from '@/src/core/tournaments/TournamentScreen';

export default function TournamentRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TournamentScreen id={Number(id)} />;
}
