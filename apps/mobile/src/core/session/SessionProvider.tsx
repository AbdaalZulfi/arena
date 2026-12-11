import {
  createArenaSession,
  type ArenaSession,
  type Me,
  type SessionState,
  type SessionStore,
} from '@arena/shared';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { API_URL } from '@/src/core/config';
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

  const value = useMemo<SessionContextValue>(
    () => ({ session, state, ready, me: state.status === 'guest' ? null : state.me }),
    [state, ready],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession outside SessionProvider');
  return value;
}

/** The typed API client (adds the token, refreshes on 401). */
export function useApi() {
  return useSession().session.client;
}
