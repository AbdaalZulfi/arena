import type { components, LeagueEvent } from '@arena/shared';
import type { QueryClient, QueryKey } from '@tanstack/react-query';

/**
 * A match being played right now, as the server holds it: its players and heroes, the count so far, who
 * is marked the winner, and a version that goes up with every change.
 */
export type LiveMatch = components['schemas']['LiveMatchDto'];

/** The league's matches being played: read once, then kept current by the event stream. */
export const liveKey = (leagueId: number): QueryKey => ['mlbb', 'live', leagueId];

/** What can happen to the list: a match as the server has it now, or a match that is over (by its id). */
type Change = { put: LiveMatch } | { drop: number };

/**
 * What this phone remembers of the changes it was told, per league. recent: the last changes in the
 * order they came, each with a number, so a list that was asked for before they arrived can have them
 * put on again. dropped: matches that are over; a late word about one never brings it back.
 */
interface Log {
  seq: number;
  recent: { seq: number; change: Change }[];
  dropped: Set<number>;
}

const KEEP = 100;
const logs = new Map<number, Log>();

function logOf(leagueId: number): Log {
  let log = logs.get(leagueId);
  if (!log) {
    log = { seq: 0, recent: [], dropped: new Set() };
    logs.set(leagueId, log);
  }
  return log;
}

/** One change on a list. The newest state of a match wins; the same change twice changes nothing. */
function apply(live: LiveMatch[], change: Change, dropped: ReadonlySet<number>): LiveMatch[] {
  if ('drop' in change) return live.some((m) => m.id === change.drop) ? live.filter((m) => m.id !== change.drop) : live;
  const match = change.put;
  if (dropped.has(match.id)) return live;
  const held = live.find((m) => m.id === match.id);
  if (!held) return [...live, match];
  return held.version >= match.version ? live : live.map((m) => (m.id === match.id ? match : m));
}

function change(queryClient: QueryClient, leagueId: number, c: Change): void {
  const log = logOf(leagueId);
  log.seq += 1;
  log.recent.push({ seq: log.seq, change: c });
  if (log.recent.length > KEEP) log.recent.shift();
  if ('drop' in c) {
    log.dropped.add(c.drop);
    if (log.dropped.size > KEEP) log.dropped.delete(log.dropped.values().next().value as number);
  }
  queryClient.setQueryData<LiveMatch[]>(liveKey(leagueId), (old) => (old ? apply(old, c, log.dropped) : old));
}

/**
 * A match as the server just gave it (the answer to a call, or an event on the stream). An older state
 * than the one already held is dropped, so an answer that comes in after a later event never takes the
 * screen back.
 */
export function putLive(queryClient: QueryClient, leagueId: number, match: LiveMatch): void {
  change(queryClient, leagueId, { put: match });
}

/** A match that is over: saved, left by everyone, or replaced. */
export function dropLive(queryClient: QueryClient, leagueId: number, id: number): void {
  change(queryClient, leagueId, { drop: id });
}

/** Where the changes stand now: taken before asking the server for the list. */
export function liveMark(leagueId: number): number {
  return logOf(leagueId).seq;
}

/**
 * A list the server answered with, brought up to date: every change that reached this phone after the
 * question was sent is put on it again. The answer is a picture of one moment; a change can overtake it
 * on the way here, and without this the older picture would win.
 */
export function liveSince(leagueId: number, mark: number, fetched: LiveMatch[]): LiveMatch[] {
  const log = logOf(leagueId);
  return log.recent.filter((r) => r.seq > mark).reduce((live, r) => apply(live, r.change, log.dropped), fetched);
}

const isLive = (p: unknown): p is LiveMatch => {
  const m = p as Partial<LiveMatch> | null;
  return !!m && typeof m.id === 'number' && typeof m.version === 'number' && typeof m.player1Id === 'number' && typeof m.player2Id === 'number';
};

/**
 * The stream's match events carry the match itself, so they go straight into the list: nothing is asked
 * of the server again, and the count moves on every screen as it's tapped.
 */
export function applyLiveEvent(event: LeagueEvent, leagueId: number, queryClient: QueryClient): void {
  const payload = event.payload as Record<string, unknown> | null | undefined;
  if (event.kind === 'match.started' || event.kind === 'match.live') {
    if (isLive(payload)) putLive(queryClient, leagueId, payload);
  } else if (event.kind === 'match.stopped') {
    if (typeof payload?.id === 'number') dropLive(queryClient, leagueId, payload.id);
  }
}
