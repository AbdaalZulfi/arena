import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';

import { showDice, warmDice } from '@/src/core/dice/host';
import { useRollLives, type Tournament } from '@/src/core/tournaments/api';

/** The roll that is up now, so it isn't started again under itself. */
const rolling = new Set<string>();

/**
 * Your dice in a Lucky Lives tournament (owner 2026-12-30), for as long as you haven't thrown them: nobody has
 * lives until they do. Tap, and the server draws your number there and then, once (owner 2027-01-01: "I want
 * a value on the spot"); the dice fall to it. Thrown on one device, they are thrown on all of them; a tournament
 * started over is rolled again. Only on the tournament's own page, while you're looking at it: never on the
 * Events tab, nor from a page left open under another (owner 2027-01-01). It draws nothing itself.
 */
export function LivesRoll({ tournament: t, leagueId, myId }: { tournament: Tournament | null | undefined; leagueId: number; myId: number | null }) {
  const roll = useRollLives(leagueId);
  const mine = t?.entries.find((e) => e.userId === myId);
  const id = t && mine && mine.lives == null && t.format === 'lucky_lives' && t.status === 'live' ? t.id : null;
  const key = id === null ? null : `${id}:${t?.startedAt ?? ''}:${myId}`;
  const title = t?.title ?? '';
  const looking = useIsFocused();
  useEffect(() => {
    if (!looking || id === null || key === null || myId === null || rolling.has(key)) return;
    rolling.add(key);
    // The dice are got ready first (the scene built out of sight, the sounds made), so that showing them
    // has nothing left to do; the roll follows a moment later.
    warmDice();
    let waiting = true;
    const soon = setTimeout(() => {
      waiting = false;
      showDice({ title, lives: null, draw: () => roll(id, myId), onDone: () => rolling.delete(key) });
    }, 450);
    return () => { if (waiting) { clearTimeout(soon); rolling.delete(key); } };
  }, [looking, id, key, myId, title, roll]);
  return null;
}
