import type { QueryKey } from '@tanstack/react-query';

import { liveKey } from '@/src/games/mlbb/liveCache';

/** What a tournament match keeps per game: who has picked, the bans, both heroes and each hand. */
export const seriesKeys = (leagueId: number): QueryKey[] => [['mlbb', 'picks', leagueId], ['mlbb', 'bans', leagueId], ['mlbb', 'face-off', leagueId], ['mlbb', 'hand', leagueId]];

/**
 * What a league event changes in MLBB's cached data (useLeagueEvents asks through the registry), so an
 * event refetches only that instead of everything. '*': everything of this league (a fresh stream after
 * the app was away, when events may have been missed). 'open': the stream has just connected for the
 * first time; what must be exact from that moment on is read once more, since it may have been read a
 * moment before the stream was listening.
 *
 * The matches being played aren't here: their events carry the match itself and go straight into the
 * list (applyLiveEvent), with nothing asked of the server.
 */
export function mlbbEventKeys(kind: string, leagueId: number): QueryKey[] {
  const bootstrap: QueryKey = ['mlbb', 'bootstrap', leagueId];
  const seasons: QueryKey = ['mlbb', 'season', leagueId];
  const tournament = seriesKeys(leagueId);
  switch (kind) {
    case '*':
      return [bootstrap, seasons, liveKey(leagueId), ...tournament];
    case 'open':
      return [liveKey(leagueId), ['mlbb', 'face-off', leagueId]];
    // Synced heroes or new portraits: every league's hero list and prints.
    case 'characters.updated':
      return [['mlbb']];
    // The game's texts, win rates or counters were fetched again: the guide's one read.
    case 'mlbb.guide.updated':
      return [['mlbb', 'guide']];
    case 'match.started':
    case 'match.live':
    case 'match.stopped':
      return [];
    // A tournament match saved moves it on to its next game: its heroes, hands and picks are that game's.
    case 'match.created':
      return [bootstrap, ...tournament];
    // An edit can be to an earlier season's match; one taken back puts a tournament match a game back.
    case 'match.updated':
    case 'match.deleted':
    case 'match.undone':
      return [bootstrap, seasons, ...tournament];
    case 'lists.updated':
    case 'season.updated':
      return [bootstrap];
    case 'season.closed':
      return [bootstrap, seasons];
    case 'tournament.reminded':
      return [];
    default:
      return kind.startsWith('tournament.') ? tournament : [];
  }
}
