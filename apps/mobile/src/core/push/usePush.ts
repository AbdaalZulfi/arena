import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';

import { linkUser, startPush } from '@/src/core/push/push';
import { useSession } from '@/src/core/session/SessionProvider';

/** Starts push at launch, keeps it tied to whoever is signed in, and opens a tapped notification's page. */
export function usePush(): void {
  const router = useRouter();
  const { ready, me } = useSession();
  useEffect(() => {
    startPush((path) => router.push(path as Href));
  }, [router]);
  useEffect(() => {
    if (ready) linkUser(me?.id ?? null);
  }, [ready, me?.id]);
}
