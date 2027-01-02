import type { StatsMatch } from '@arena/shared';

import type { MlbbMatch } from '@/src/games/mlbb/api';

type Played = StatsMatch & Pick<MlbbMatch, 'id' | 'createdAt'>;

const made = new WeakMap<readonly MlbbMatch[], Played[]>();

/**
 * MLBB's matches as the shared stats code reads them (roles and heroes null rather than absent). One
 * conversion per list: the same list (a bootstrap's matches, a season's) gives back the same array, so
 * every screen that reads it shares the work and memos keyed on it stay put.
 */
export function asStats(matches: readonly MlbbMatch[]): Played[] {
  let out = made.get(matches);
  if (!out) {
    out = matches.map((m) => ({ ...m, role: m.role ?? null, character1Id: m.character1Id ?? null, character2Id: m.character2Id ?? null }));
    made.set(matches, out);
  }
  return out;
}
