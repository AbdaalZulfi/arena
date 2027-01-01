import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';

import { showDice, warmDice } from '@/src/core/dice/host';
import { kv } from '@/src/core/storage/kv';
import type { Tournament } from '@/src/core/tournaments/api';

/** Rolls opened in this run of the app, so one that is showing isn't started again. */
const rolling = new Set<string>();

/**
 * Your lives in a Lucky Lives tournament, rolled for you once when it starts (owner 2026-12-30). The server
 * has already rolled its three dice and stored the lives; this is how you learn the number: three dice you
 * throw yourself (the dice stage, over the whole app), which land on a throw that adds up to it. Once per
 * start on a device (a tournament started over has new lives, so a new roll), and only while it's live. Only on
 * the tournament's own page, while you're looking at it: never on the Events tab, nor from a page left open
 * under another (owner 2027-01-01). It draws nothing itself.
 */
export function LivesRoll({ tournament: t, myId }: { tournament: Tournament | null | undefined; myId: number | null }) {
  const lives = t && myId !== null ? (t.entries.find((e) => e.userId === myId)?.lives ?? null) : null;
  const key = t && myId !== null && t.format === 'lucky_lives' && t.status === 'live' && lives !== null ? `lives-roll:${t.id}:${t.startedAt ?? ''}:${myId}` : null;
  const title = t?.title ?? '';
  const looking = useIsFocused();
  useEffect(() => {
    if (!looking || key === null || lives === null || rolling.has(key) || kv.getString(key) !== null) return;
    rolling.add(key);
    // The dice are got ready first (the scene built out of sight, the sounds made), so that showing them
    // has nothing left to do; the roll follows a moment later.
    warmDice();
    let waiting = true;
    const soon = setTimeout(() => {
      waiting = false;
      showDice({ title, lives, onDone: () => kv.set(key, '1') });
    }, 450);
    return () => { if (waiting) { clearTimeout(soon); rolling.delete(key); } };
  }, [looking, key, lives, title]);
  return null;
}
