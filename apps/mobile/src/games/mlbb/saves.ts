import {
  createSaveQueue,
  type ArenaSession,
  type components,
  type PendingSave,
  type SendOutcome,
} from '@arena/shared';
import type { QueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import { kv } from '@/src/core/storage/kv';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';

export type CreateMatch = components['schemas']['CreateMatchRequest'];
export type MatchDto = components['schemas']['MatchDto'];

const KEY = 'arena.mlbb.pendingSaves';

/** MLBB match saves waiting on this phone (PLAN.md 12), persisted in MMKV. */
export const saveQueue = createSaveQueue<CreateMatch>({
  load: () => {
    try {
      return JSON.parse(kv.getString(KEY) ?? '[]') as PendingSave<CreateMatch>[];
    } catch {
      return [];
    }
  },
  save: (items) => kv.set(KEY, JSON.stringify(items)),
});

export function newKey(): string {
  // RFC 4122 v4. Browsers have crypto.getRandomValues; the Android app's Hermes engine doesn't (it
  // crashed Face-off), so fall back to Math.random. The key only has to be unique per match (the
  // server's idempotency check), not secret.
  const b = new Uint8Array(16);
  const cryptoApi = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (typeof cryptoApi?.getRandomValues === 'function') cryptoApi.getRandomValues(b);
  else for (let i = 0; i < 16; i += 1) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** One attempt to save a match. Never throws: the outcome says what to do with it. */
export async function sendMatch(
  session: ArenaSession,
  leagueId: number,
  body: CreateMatch,
  key: string,
): Promise<{ outcome: SendOutcome; match?: MatchDto }> {
  try {
    const { data, error, response } = await session.client.POST('/v1/mlbb/leagues/{leagueId}/matches', {
      params: { path: { leagueId }, header: { 'Idempotency-Key': key } },
      body,
    });
    if (data) return { outcome: { kind: 'saved' }, match: data };
    if (response.status === 401) return { outcome: { kind: 'signedOut' } };
    if (response.status >= 500 || response.status === 429) return { outcome: { kind: 'offline' } };
    const e = (error as { error?: { code?: string; message?: string } } | undefined)?.error;
    return { outcome: { kind: 'rejected', code: e?.code ?? `HTTP_${response.status}`, message: e?.message ?? 'Not saved.' } };
  } catch {
    return { outcome: { kind: 'offline' } };
  }
}

/** Waiting saves, live. */
export function usePendingSaves(leagueId: number): PendingSave<CreateMatch>[] {
  const all = useSyncExternalStore(saveQueue.subscribe, () => kv.getString(KEY) ?? '[]');
  try {
    return (JSON.parse(all) as PendingSave<CreateMatch>[]).filter((p) => p.leagueId === leagueId);
  } catch {
    return [];
  }
}

/**
 * Retries waiting saves when the app comes to the foreground, when the session becomes usable, and
 * every 30 s while something is waiting. Refreshes the league data after anything got through.
 */
export function useFlushPendingSaves(queryClient: QueryClient) {
  const { session, state } = useSession();
  useEffect(() => {
    const flush = async () => {
      if (saveQueue.list().length === 0 || session.getState().status === 'guest') return;
      const result = await saveQueue.flush(async (p) => (await sendMatch(session, p.leagueId, p.body, p.key)).outcome);
      if (result.saved > 0) queryClient.invalidateQueries({ queryKey: ['mlbb', 'bootstrap'] });
    };
    flush();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') flush();
    });
    const timer = setInterval(flush, 30_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [session, state.status, queryClient]);
}

/** Puts a just-saved match into the cached bootstrap, so Play and History update at once. */
export function addMatchToCache(queryClient: QueryClient, leagueId: number, match: MatchDto) {
  queryClient.setQueryData<MlbbBootstrap>(['mlbb', 'bootstrap', leagueId], (old) =>
    old && !old.matches.some((m) => m.id === match.id) ? { ...old, matches: [...old.matches, match] } : old,
  );
}

export function removeMatchFromCache(queryClient: QueryClient, leagueId: number, matchId: number) {
  queryClient.setQueryData<MlbbBootstrap>(['mlbb', 'bootstrap', leagueId], (old) =>
    old ? { ...old, matches: old.matches.filter((m) => m.id !== matchId) } : old,
  );
}
