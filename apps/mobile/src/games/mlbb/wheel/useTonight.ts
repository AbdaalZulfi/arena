import { useCallback, useState } from 'react';

import { kv } from '@/src/core/storage/kv';

/**
 * Who's playing and which roles are on the wheel tonight (PLAN.md 8.1.1). Kept on this phone only,
 * per league, as the ids switched OFF, so new players and roles are on by default.
 */
export interface Tonight {
  offPlayers: number[];
  offRoles: number[];
}

const key = (leagueId: number) => `arena.tonight.${leagueId}`;

function load(leagueId: number): Tonight {
  try {
    const raw = kv.getString(key(leagueId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Tonight>;
      return { offPlayers: parsed.offPlayers ?? [], offRoles: parsed.offRoles ?? [] };
    }
  } catch {
    // A corrupt value just resets tonight to "everyone".
  }
  return { offPlayers: [], offRoles: [] };
}

export function useTonight(leagueId: number) {
  const [tonight, setTonight] = useState<Tonight>(() => load(leagueId));
  const save = useCallback(
    (next: Tonight) => {
      kv.set(key(leagueId), JSON.stringify(next));
      setTonight(next);
    },
    [leagueId],
  );
  return { tonight, save };
}
