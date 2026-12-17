import type { QueryKey } from '@tanstack/react-query';

/**
 * What a league event changes in MLBB's cached data (useLeagueEvents asks through the registry), so an
 * event refetches only that instead of everything. '*': everything of this league (a fresh stream after
 * the app was away, when events may have been missed).
 */
export function mlbbEventKeys(kind: string, leagueId: number): QueryKey[] {
  const bootstrap: QueryKey = ['mlbb', 'bootstrap', leagueId];
  const seasons: QueryKey = ['mlbb', 'season', leagueId];
  const tournament: QueryKey[] = [['mlbb', 'picks', leagueId], ['mlbb', 'bans', leagueId], ['mlbb', 'face-off', leagueId], ['mlbb', 'hand', leagueId]];
  switch (kind) {
    case '*':
      return [bootstrap, seasons, ...tournament];
    // Synced heroes or new portraits: every league's hero list and prints.
    case 'characters.updated':
      return [['mlbb']];
    case 'match.created':
    case 'match.started':
    case 'match.stopped':
      return [bootstrap];
    // An edit can be to an earlier season's match.
    case 'match.updated':
    case 'match.deleted':
    case 'match.undone':
      return [bootstrap, seasons];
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
