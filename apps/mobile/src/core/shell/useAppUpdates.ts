import * as Updates from 'expo-updates';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { useToast } from '@/src/ui/Toast';

const MIN_GAP_MS = 60_000;

/**
 * Over-the-air updates in the installed app (PLAN.md 14). By default expo-updates only looks for an
 * update at a cold start and runs it at the next one, so coming back from the background never
 * showed new code. This checks at start and whenever the app comes back to the front (at most once
 * a minute), downloads a new update, and offers "Restart" to run it straight away. Off on the web
 * (the site is always current) and in development.
 */
export function useAppUpdates(): void {
  const toast = useToast();
  const busy = useRef<boolean>(false);
  const last = useRef<number>(0);

  useEffect(() => {
    if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) return;
    const check = async () => {
      const now = Date.now();
      if (busy.current || now - last.current < MIN_GAP_MS) return;
      busy.current = true;
      last.current = now;
      try {
        const found = await Updates.checkForUpdateAsync();
        if (!found.isAvailable) return;
        const fetched = await Updates.fetchUpdateAsync();
        if (!fetched.isNew) return;
        toast.show({
          message: 'New version ready',
          action: { label: 'Restart', onPress: () => void Updates.reloadAsync() },
          duration: 60_000,
        });
      } catch {
        // Offline or the update server is unreachable: try again next time.
      } finally {
        busy.current = false;
      }
    };
    void check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => sub.remove();
  }, [toast]);
}

/** "1.0.0 · update 12f0d675, 12 Dec" in the app; just the version on the web or the built-in code. */
export function versionLabel(base: string): string {
  if (Platform.OS === 'web' || !Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.updateId) return base;
  const when = Updates.createdAt ? `, ${Updates.createdAt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : '';
  return `${base} · update ${Updates.updateId.slice(0, 8)}${when}`;
}
