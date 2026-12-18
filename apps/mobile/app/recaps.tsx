import { Redirect } from 'expo-router';

import { RecapsScreen } from '@/src/core/season/RecapsScreen';
import { useSession } from '@/src/core/session/SessionProvider';

/** Your recaps and your poster, in one place. */
export default function RecapsRoute() {
  const { me } = useSession();
  if (!me) return <Redirect href="/settings" />;
  return <RecapsScreen />;
}
