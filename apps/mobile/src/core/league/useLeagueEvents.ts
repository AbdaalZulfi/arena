import { openEventStream, type EventStream } from '@arena/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { API_URL } from '@/src/core/config';

/** Events that concern every league (a new league, synced heroes): refresh everything. */
const GLOBAL_KINDS = new Set(['league.created', 'characters.updated']);

/**
 * Live updates for the league on screen (PLAN.md 6.2, acceptance: a match saved on one phone shows
 * on another within 2 s). One stream per open league; any event refreshes that league's cached data
 * (every query whose key holds the league id: core and game module alike, so core needs no game
 * knowledge), a global event refreshes everything. Events are deduped by id and batched for 250 ms.
 * The stream closes while the app is in the background and reopens, catching up from the last
 * event, when it comes back.
 */
export function useLeagueEvents(leagueId: number | null): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (leagueId == null) return;
    let stream: EventStream | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let refreshAll = false;
    let opens = 0;
    const seen = new Set<number>();

    const flush = () => {
      timer = null;
      if (refreshAll) void queryClient.invalidateQueries();
      else void queryClient.invalidateQueries({ predicate: (q) => q.queryKey.includes(leagueId) });
      refreshAll = false;
    };
    const queue = (all: boolean) => {
      refreshAll = refreshAll || all;
      if (timer === null) timer = setTimeout(flush, 250);
    };

    const start = () => {
      if (stream) return;
      stream = openEventStream({
        url: `${API_URL}/v1/leagues/${leagueId}/events`,
        onEvent: (event) => {
          if (seen.has(event.id)) return;
          seen.add(event.id);
          if (seen.size > 500) seen.delete(seen.values().next().value as number);
          queue(GLOBAL_KINDS.has(event.kind));
        },
        // A reopened stream replays what it missed, but refresh anyway in case the gap was long.
        onOpen: () => {
          opens += 1;
          if (opens > 1) queue(false);
        },
      });
    };
    const stop = () => {
      stream?.close();
      stream = null;
    };

    start();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') start();
      else if (state === 'background') stop();
    });
    return () => {
      sub.remove();
      stop();
      if (timer !== null) clearTimeout(timer);
    };
  }, [leagueId, queryClient]);
}
