import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useSession } from '@/src/core/session/SessionProvider';
import { useLiveList } from '@/src/games/mlbb/live';
import { dropLive, liveKey, putLive, type LiveMatch } from '@/src/games/mlbb/liveCache';

export type Side = 'left' | 'right';

/** A match's count as the page shows it: each side's kills and who is marked the winner. */
export interface Score {
  left: number;
  right: number;
  winner: Side | null;
}

const ZERO: Score = { left: 0, right: 0, winner: null };

/** While the server can't be reached, what's waiting is tried again this often. */
const RETRY_MS = 4_000;

type Action =
  | { do: 'start'; left: number; right: number }
  | { do: 'kill'; side: Side; delta: 1 | -1 }
  | { do: 'winner'; side: Side | null };

interface Options {
  leagueId: number;
  /** The tournament match this page plays; null for a match off the wheel. */
  seriesId: number | null;
  role: string;
  leftId: number;
  rightId: number;
  /** The most kills the game counts to. */
  max: number;
  /** This person may start, count and mark (a player of the match, the admin; never someone watching). */
  canScore: boolean;
  /** The match was up and is over, and not by this phone saving it (saved or ended on another phone). */
  onGone: () => void;
}

/**
 * The match on this page, as everyone has it (owner 2026-12-19: one match, the same on every screen).
 *
 * The server holds the match: that it has started, each side's kills, who is marked the winner. This
 * page shows the server's match and asks the server for every change (Start, a kill, the winner mark);
 * the answer, and the same change on every other screen, arrive as the match itself. So two phones
 * counting the same match add up, and someone watching sees the count move.
 *
 * A tap shows at once, before the server answers: while this phone has changes on their way, the page
 * shows its own running count (what it last showed, plus the taps), and goes back to the server's match
 * when the last answer is in. Changes go one at a time, in the order they were tapped.
 *
 * With no signal the match is still played: the count stays on this phone, the changes wait and are tried
 * again, and saving goes through the offline queue as before. When the server is back first, the match is
 * put up on the score this phone has.
 */
export function useLiveScore(options: Options) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  const o = useRef<Options>(options);
  o.current = options;
  const { leagueId, seriesId, role, leftId, rightId } = options;

  // Asked for so this page draws again when the list changes; read fresh from the store below, so the
  // server's answer and "nothing on its way any more" are seen in the same draw.
  void useLiveList(leagueId).data;
  const list = queryClient.getQueryData<LiveMatch[]>(liveKey(leagueId)) ?? [];
  const row =
    list.find((m) =>
      seriesId !== null
        ? m.seriesId === seriesId
        : m.seriesId == null && m.role === role && ((m.player1Id === leftId && m.player2Id === rightId) || (m.player1Id === rightId && m.player2Id === leftId)),
    ) ?? null;

  const [startedHere, setStartedHere] = useState<boolean>(false);
  const [local, setLocal] = useState<Score>(ZERO);
  const [busy, setBusy] = useState<boolean>(false);

  const fromRow = (m: LiveMatch): Score => {
    const flipped = m.player1Id !== leftId;
    const winner: Side | null = m.winnerId == null ? null : m.winnerId === leftId ? 'left' : 'right';
    return { left: flipped ? m.kills2 : m.kills1, right: flipped ? m.kills1 : m.kills2, winner };
  };
  const score: Score = row && !busy ? fromRow(row) : local;
  const shown = useRef<Score>(score);
  shown.current = score;

  const queue = useRef<Action[]>([]);
  const running = useRef<Promise<void> | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef<boolean>(true);
  /** The server's id of this match, once known. */
  const liveId = useRef<number | null>(null);
  /** The match as last seen up; to tell when it has gone. */
  const seen = useRef<number | null>(null);
  /** This phone is on the match (it started it, joined it or changed it): it says so when it leaves. */
  const onIt = useRef<number | null>(null);
  const savedHere = useRef<boolean>(false);
  /** Calls outside the count (joining, leaving), one after another. */
  const side = useRef<Promise<unknown>>(Promise.resolve());

  const accept = (m: LiveMatch) => {
    liveId.current = m.id;
    onIt.current = m.id;
    putLive(queryClient, o.current.leagueId, m);
  };

  /** One change to the server. 'retry': it couldn't be reached; the change waits. */
  const send = async (action: Action): Promise<'done' | 'retry'> => {
    const at = o.current;
    const path = { leagueId: at.leagueId };
    const id = liveId.current;
    const waits = (status: number) => status === 401 || status === 429 || status >= 500;
    try {
      if (action.do === 'start') {
        // Everything tapped before this goes with it as the score to start on.
        const folded = queue.current.length;
        const s = shown.current;
        const { data, response } = await session.client.PUT('/v1/mlbb/leagues/{leagueId}/matches/live', {
          params: { path },
          body: {
            role: at.role,
            player1Id: at.leftId,
            character1Id: action.left,
            player2Id: at.rightId,
            character2Id: action.right,
            seriesId: at.seriesId,
            kills1: s.left,
            kills2: s.right,
            winnerId: s.winner === null ? null : s.winner === 'left' ? at.leftId : at.rightId,
          },
        });
        if (data) {
          accept(data);
          // A new match took this phone's score, and a match that was already up keeps its own: either
          // way what was tapped before is settled. Only a hero changed on a match this phone was already
          // on leaves the taps after it to be counted.
          queue.current.splice(0, response.status === 201 || id === null ? folded : 1);
          return 'done';
        }
        if (waits(response.status)) return 'retry';
        // The server won't put it up (it says why when the match is saved): it's played on this phone.
        queue.current = [];
        return 'done';
      }
      if (id === null) {
        // Nothing to count on: the match went while this waited.
        queue.current.shift();
        return 'done';
      }
      const live = { leagueId: at.leagueId, liveId: id };
      const { data, response } =
        action.do === 'kill'
          ? await session.client.POST('/v1/mlbb/leagues/{leagueId}/matches/live/{liveId}/kills', {
              params: { path: live },
              body: { playerId: action.side === 'left' ? at.leftId : at.rightId, delta: action.delta },
            })
          : await session.client.PUT('/v1/mlbb/leagues/{leagueId}/matches/live/{liveId}/winner', {
              params: { path: live },
              body: { winnerId: action.side === null ? null : action.side === 'left' ? at.leftId : at.rightId },
            });
      if (data) {
        accept(data);
        queue.current.shift();
        return 'done';
      }
      if (waits(response.status)) return 'retry';
      if (response.status === 409) {
        // It isn't being played any more (saved or ended elsewhere): the page follows when it leaves the list.
        queue.current = [];
        liveId.current = null;
        dropLive(queryClient, at.leagueId, id);
        return 'done';
      }
      queue.current.shift(); // not allowed, or not valid: dropped, and the server's match shows again
      return 'done';
    } catch {
      return 'retry';
    }
  };

  const pump = useCallback((): void => {
    if (retry.current !== null) clearTimeout(retry.current);
    retry.current = null;
    if (running.current) return;
    running.current = (async () => {
      let waiting = false;
      while (queue.current.length > 0 && alive.current && !waiting) {
        waiting = (await send(queue.current[0]!)) === 'retry';
      }
      running.current = null;
      if (!alive.current) return;
      if (waiting && queue.current.length > 0) retry.current = setTimeout(pump, RETRY_MS);
      else setBusy(false);
    })();
    // send reads everything it needs through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** A tap: shown at once, then on its way. */
  const act = (action: Action, next: Score) => {
    shown.current = next;
    setLocal(next);
    setBusy(true);
    queue.current.push(action);
    pump();
  };

  /** Start, or a hero changed after it: the match is up for everyone, with these heroes. */
  const start = (left: number, right: number) => {
    if (!o.current.canScore) return;
    setStartedHere(true);
    act({ do: 'start', left, right }, shown.current);
  };
  const addKill = (which: Side, delta: 1 | -1) => {
    if (!o.current.canScore) return;
    const s = shown.current;
    const kills = Math.max(0, Math.min(o.current.max, s[which] + delta));
    if (kills === s[which]) return;
    act({ do: 'kill', side: which, delta }, { ...s, [which]: kills });
  };
  const setWinner = (which: Side | null) => {
    if (!o.current.canScore) return;
    act({ do: 'winner', side: which }, { ...shown.current, winner: which });
  };

  /** Back to a match that hasn't started: nothing waiting, nothing counted. */
  const reset = useCallback(() => {
    queue.current = [];
    if (retry.current !== null) clearTimeout(retry.current);
    retry.current = null;
    setStartedHere(false);
    setLocal(ZERO);
    setBusy(false);
  }, []);

  /** This phone saved the match: it's over here at once, without waiting to be told. */
  const saved = () => {
    const id = liveId.current ?? seen.current;
    savedHere.current = seen.current !== null;
    onIt.current = null; // the server took it down with the save: nothing to leave
    liveId.current = null;
    if (id !== null) dropLive(queryClient, leagueId, id);
    reset();
  };

  // The match came up, changed hands or went.
  const rowId = row?.id ?? null;
  useEffect(() => {
    if (rowId !== null) {
      seen.current = rowId;
      liveId.current = rowId;
      // Someone who can score it has it open: it stays up while they do, whoever else backs out.
      if (o.current.canScore && onIt.current !== rowId) {
        onIt.current = rowId;
        side.current = side.current
          .then(() => session.client.PUT('/v1/mlbb/leagues/{leagueId}/matches/live/{liveId}/here', { params: { path: { leagueId, liveId: rowId } } }))
          .catch(() => undefined);
      }
      return;
    }
    if (seen.current === null) return;
    seen.current = null;
    liveId.current = null;
    onIt.current = null;
    reset();
    const mine = savedHere.current;
    savedHere.current = false;
    if (!mine) o.current.onGone();
  }, [rowId, leagueId, session, reset]);

  // Off the page without saving (back button, swipe): this phone isn't on the match any more. It comes
  // down for everyone once nobody is.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (retry.current !== null) clearTimeout(retry.current);
      if (onIt.current === null && !running.current) return;
      const client = session.client;
      void Promise.all([running.current, side.current])
        .then(() => (onIt.current === null ? undefined : client.DELETE('/v1/mlbb/leagues/{leagueId}/matches/live', { params: { path: { leagueId } } })))
        .catch(() => undefined);
    };
  }, [session, leagueId]);

  return {
    /** The server's match for this page, when it's up. */
    live: row,
    started: row !== null || startedHere,
    /** Changes from this phone are on their way (or waiting for a signal). */
    busy,
    kills: { left: score.left, right: score.right } as Record<Side, number>,
    winner: score.winner,
    start,
    addKill,
    setWinner,
    saved,
    reset,
  };
}
