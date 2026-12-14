import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';

import { linkUser, pushState, startPush } from '@/src/core/push/push';
import { reportAppPush } from '@/src/core/push/report';
import { useSession } from '@/src/core/session/SessionProvider';

/**
 * Starts push at launch, keeps it tied to whoever is signed in, opens a tapped notification's page,
 * and (Android) tells Arena whether the app's push is on (app first, PLAN.md 3.10).
 */
export function usePush(): void {
  const router = useRouter();
  const { ready, me, session } = useSession();
  useEffect(() => {
    startPush((path) => router.push(path as Href));
  }, [router]);
  useEffect(() => {
    if (!ready) return;
    linkUser(me?.id ?? null);
    // The Android app checks in once per start, so its user's pushes come to the app only.
    if (me) void pushState().then((state) => reportAppPush(session.client, state));
  }, [ready, me, session.client]);
}
