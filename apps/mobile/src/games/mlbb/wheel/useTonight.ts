import { useCallback, useRef, useState } from 'react';

import { kv } from '@/src/core/storage/kv';

/**
 * Who's playing and which roles are on the wheel tonight (PLAN.md 8.1.1). Kept on this phone only,
 * per league, as the ids switched OFF, so new players and roles are on by default.
 */
export interface Tonight {
  offPlayers: number[];
  offRoles: number[];
  /** The fair draw: pairs who have met less this season come up more. Off by default. */
  fair: boolean;
}

const key = (leagueId: number) => `arena.tonight.${leagueId}`;

function load(leagueId: number): Tonight {
  try {
    const raw = kv.getString(key(leagueId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Tonight>;
      return { offPlayers: parsed.offPlayers ?? [], offRoles: parsed.offRoles ?? [], fair: parsed.fair ?? false };
    }
  } catch {
    // A corrupt value just resets tonight to "everyone".
  }
  return { offPlayers: [], offRoles: [], fair: false };
}

/** A whole new tonight (the sheet's Done), or a change to the latest one (a toggle beside the wheel). */
export type TonightChange = Tonight | ((current: Tonight) => Tonight);

export function useTonight(leagueId: number) {
  const [tonight, setTonight] = useState<Tonight>(() => load(leagueId));
  // Toggles beside the wheel apply at once; two quick taps must both count, so a change builds on
  // the last saved value rather than the one the screen last drew.
  const latest = useRef<Tonight>(tonight);
  const save = useCallback(
    (change: TonightChange) => {
      const next = typeof change === 'function' ? change(latest.current) : change;
      latest.current = next;
      kv.set(key(leagueId), JSON.stringify(next));
      setTonight(next);
    },
    [leagueId],
  );
  return { tonight, save };
}
