import { openEventStream, type EventStream } from '@arena/shared';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { API_URL } from '@/src/core/config';
import { gameModules } from '@/src/games/registry';

/** What an event changes in core's cached data; '*' is everything of the league. */
function coreKeys(kind: string, leagueId: number): QueryKey[] {
  const tournaments: QueryKey[] = [['tournaments', leagueId], ['titles', leagueId]];
  switch (kind) {
    case '*':
      return [['league', leagueId], ...tournaments];
    case 'league.created':
      return [['leagues']];
    case 'app.released':
      return [['app', 'android']];
    case 'lists.updated':
    case 'season.updated':
    case 'season.closed':
      return [['league', leagueId]];
    // A tournament match edited or removed afterwards can change its results.
    case 'match.updated':
    case 'match.deleted':
    case 'match.undone':
      return tournaments;
    case 'tournament.reminded':
      return [];
    // A card used outside a game (Recharge, Challenge), or a pack scratched open (a card may have changed
    // hands): your cards, your packs and the tournaments.
    case 'card.used':
    case 'card.pack':
      return tournaments;
    default:
      return kind.startsWith('tournament.') ? tournaments : [];
  }
}

/** Everything cached of a league: core's own data and its game module's (what a pull to refresh, or a stream that was away, asks for again). */
export function leagueKeys(leagueId: number, gameId: string | null | undefined): QueryKey[] {
  const moduleKeys = gameId ? gameModules[gameId]?.eventKeys : undefined;
  return [...coreKeys('*', leagueId), ...(moduleKeys?.('*', leagueId) ?? [])];
}

/**
 * Live updates for the league on screen (PLAN.md 6.2, acceptance: a match saved on one phone shows on
 * another within 2 s). One stream per open league. Each event refetches only what it changes: core's own
 * data here, the game module's through its eventKeys (so core needs no game knowledge); reminders change
 * nothing. Events are deduped by id and batched for 250 ms. The stream closes while the app is in the
 * background; when it comes back a fresh stream may have missed events, so everything of the league is
 * refetched once. The stream's own reconnects carry on from the last event (Last-Event-ID) and refetch
 * nothing.
 */
export function useLeagueEvents(leagueId: number | null, gameId: string | null): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (leagueId == null) return;
    const moduleKeys = gameId ? gameModules[gameId]?.eventKeys : undefined;
    let stream: EventStream | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let opens = 0;
    const pending = new Map<string, QueryKey>();
    const seen = new Set<number>();

    const flush = () => {
      timer = null;
      for (const queryKey of pending.values()) void queryClient.invalidateQueries({ queryKey });
      pending.clear();
    };
    const queue = (kind: string) => {
      for (const key of [...coreKeys(kind, leagueId), ...(moduleKeys?.(kind, leagueId) ?? [])]) pending.set(JSON.stringify(key), key);
      if (pending.size > 0 && timer === null) timer = setTimeout(flush, 250);
    };

    const start = () => {
      if (stream) return;
      stream = openEventStream({
        url: `${API_URL}/v1/leagues/${leagueId}/events`,
        onEvent: (event) => {
          if (seen.has(event.id)) return;
          seen.add(event.id);
          if (seen.size > 500) seen.delete(seen.values().next().value as number);
          queue(event.kind);
        },
        onOpen: (resumed) => {
          opens += 1;
          if (opens > 1 && !resumed) queue('*');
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
  }, [leagueId, gameId, queryClient]);
}
