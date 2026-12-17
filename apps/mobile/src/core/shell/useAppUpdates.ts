import * as Updates from 'expo-updates';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { useToast } from '@/src/ui/Toast';

const MIN_GAP_MS = 60_000;

/**
 * Over-the-air updates in the installed app (PLAN.md 14). By default expo-updates only looks for an
 * update at a cold start and runs it at the next one, so coming back from the background never
 * showed new code. This checks at start and whenever the app comes back to the front (at most once
 * a minute), downloads a new update, and offers "Restart" to run it straight away. Off in development.
 */
export function useAppUpdates(): void {
  useWebUpdates();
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

/** The code file this page runs, by its hashed name ("entry-<hash>.js"); null outside a built site. */
function entryOf(html: string): string | null {
  return html.match(/\/_expo\/static\/js\/web\/entry-[0-9a-f]+\.js/)?.[0] ?? null;
}

/**
 * The website (PLAN.md 13, user report 2026-12-17): the page is never cached (Cloudflare passes it
 * through, the browser checks every load) and the code files have new names each deploy, so a fresh
 * load is always current. But a page left open, as an iPhone's home-screen app often is, never loads
 * again. So when it comes back to the front (at most once a minute) it fetches the page and compares the
 * code file it names with the one running; a new one offers "Reload".
 */
function useWebUpdates(): void {
  const toast = useToast();
  const last = useRef<number>(0);
  const told = useRef<boolean>(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || __DEV__ || typeof document === 'undefined') return;
    const running = entryOf(document.documentElement.outerHTML);
    if (!running) return;
    const check = async () => {
      const now = Date.now();
      if (told.current || document.visibilityState !== 'visible' || now - last.current < MIN_GAP_MS) return;
      last.current = now;
      try {
        const fresh = entryOf(await (await fetch('/', { cache: 'no-store' })).text());
        if (!fresh || fresh === running) return;
        told.current = true;
        toast.show({ message: 'New version ready', action: { label: 'Reload', onPress: () => window.location.reload() }, duration: 60_000 });
      } catch {
        // Offline: try again next time.
      }
    };
    last.current = Date.now(); // just loaded: current
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [toast]);
}

/** What the Version sheet shows (Settings › About). */
export interface AppVersionInfo {
  /** The app version, e.g. "1.0.0". */
  version: string;
  /** web: the website; built-in: the APK's own code, no update yet; update: an over-the-air update. */
  source: 'web' | 'built-in' | 'update';
  /** The update's number (the publish workflow's run number), when this is an update that has one. */
  number: string | null;
  /** When the running update was published. */
  publishedAt: Date | null;
}

export function appVersionInfo(version: string): AppVersionInfo {
  if (Platform.OS === 'web') return { version, source: 'web', number: null, publishedAt: null };
  if (!Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.updateId) {
    return { version, source: 'built-in', number: null, publishedAt: null };
  }
  return {
    version,
    source: 'update',
    number: process.env.EXPO_PUBLIC_UPDATE_NUMBER || null,
    publishedAt: Updates.createdAt ?? null,
  };
}
