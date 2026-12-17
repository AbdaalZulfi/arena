import {
  createArenaSession,
  type ArenaSession,
  type Me,
  type SessionState,
  type SessionStore,
} from '@arena/shared';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { API_URL } from '@/src/core/config';
import { queryClient, queryPersister } from '@/src/core/query/client';
import { gameModules } from '@/src/games/registry';
import { secure } from '@/src/core/storage/secure';

const KEY = 'arena.session';

/** The refresh token and last-known user, kept in the secure store (PLAN.md 7). */
const store: SessionStore = {
  async load() {
    const raw = await secure.get(KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as { refreshToken: string; me: Me | null };
    } catch {
      return null;
    }
  },
  save: (value) => secure.set(KEY, JSON.stringify(value)),
  clear: () => secure.remove(KEY),
};

/** One session for the whole app. */
const session: ArenaSession = createArenaSession({
  baseUrl: API_URL,
  store,
  deviceName: Platform.select({ ios: 'iPhone', android: 'Android phone', default: 'Browser' }),
});

interface SessionContextValue {
  session: ArenaSession;
  state: SessionState;
  /** False until the stored sign-in (if any) has been tried at launch. */
  ready: boolean;
  me: Me | null;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>(session.getState());
  const [ready, setReady] = useState<boolean>(false);

  useEffect(() => {
    const unsubscribe = session.subscribe(setState);
    session.restore().finally(() => setReady(true));
    return unsubscribe;
  }, []);

  // The same user stays the same object when only the tokens change (a refresh every few minutes), so
  // nothing that reads `me` renders again for it.
  const meRef = useRef<Me | null>(null);
  const next = state.status === 'guest' ? null : state.me;
  if (JSON.stringify(next) !== JSON.stringify(meRef.current)) meRef.current = next;
  const me = meRef.current;

  // Signing out leaves nothing of that user on the device: cached data, the saved copy of it, and what
  // the game modules keep (MLBB: the paintings, which only signed-in users may see).
  const was = useRef<Me | null>(null);
  useEffect(() => {
    if (was.current && !me) {
      // Reset, not clear: screens still showing the old data are told, drop it and fetch again as a guest.
      void queryClient.resetQueries();
      queryClient.removeQueries({ type: 'inactive' });
      void queryPersister.removeClient();
      for (const module of Object.values(gameModules)) module.forget?.();
    }
    was.current = me;
  }, [me]);

  // A token refresh changes `state` but not its status or user: readers only use those, so they don't
  // render again for it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stable = useMemo<SessionState>(() => state, [state.status, me]);
  const value = useMemo<SessionContextValue>(() => ({ session, state: stable, ready, me }), [stable, ready, me]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession outside SessionProvider');
  return value;
}

/** The typed API client (adds the token, refreshes on 401). The same object for the app's life: reading it renders nothing again. */
export function useApi() {
  return session.client;
}
