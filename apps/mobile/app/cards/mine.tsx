import { Redirect } from 'expo-router';

import { CardsScreen } from '@/src/core/cards/CardsScreen';
import { useSession } from '@/src/core/session/SessionProvider';

/** Your own power cards: only you see them. */
export default function MyCardsRoute() {
  const { me } = useSession();
  if (!me) return <Redirect href="/settings" />;
  return <CardsScreen mineOnly />;
}
