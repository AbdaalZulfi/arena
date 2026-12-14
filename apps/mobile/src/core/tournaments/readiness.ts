import { playable, type Series, type Tournament } from '@/src/core/tournaments/api';
import { gameModules } from '@/src/games/registry';

/** Per series: whether player 1 and player 2 are ready (MLBB: have picked their hero). */
export type Readiness = Record<number, [boolean, boolean]> | undefined;

const none = (): Readiness => undefined;

/**
 * The game module's "get ready first" step for tournament matches (MLBB: the blind hero pick), so core
 * can say who's ready without knowing what it means. A game without one plays straight away.
 */
export function useReadiness(gameId: string | undefined, leagueId: number, tournamentId: number | null) {
  const step = gameId ? gameModules[gameId]?.tournamentReadiness : undefined;
  const useReady = step?.useReady ?? none;
  return { ready: useReady(leagueId, tournamentId), step };
}

/** What the viewer can do with a series: get ready (pick), play it, open it (admin), wait, or nothing. */
export type SeriesAction = 'ready' | 'play' | 'open' | 'wait' | null;

export function seriesAction(t: Tournament, s: Series, myId: number | null, isAdmin: boolean, hasStep: boolean, ready: Readiness): SeriesAction {
  if (!playable(t, s) || s.role == null) return null;
  const side = myId === s.player1Id ? 0 : myId === s.player2Id ? 1 : null;
  if (!hasStep) return side !== null || isAdmin ? 'play' : null;
  const r = ready?.[s.id] ?? [false, false];
  if (r[0] && r[1]) return side !== null || isAdmin ? 'play' : null;
  // Your own match after you've picked: 'wait', still tappable to see or change your pick.
  if (side !== null) return r[side] ? 'wait' : 'ready';
  return isAdmin ? 'open' : null;
}

/** "Rauf picked · Abdaal not yet", or null once both are ready (or there's no step). */
export function readinessLine(s: Series, ready: Readiness, done: string, nameOf: (id: number | null | undefined) => string): string | null {
  if (!ready || s.player1Id == null || s.player2Id == null) return null;
  const r = ready[s.id] ?? [false, false];
  if (r[0] && r[1]) return null;
  if (!r[0] && !r[1]) return `Nobody has ${done} yet`;
  const [yes, no] = r[0] ? [s.player1Id, s.player2Id] : [s.player2Id, s.player1Id];
  return `${nameOf(yes)} ${done} · ${nameOf(no)} not yet`;
}
