import { useEffect, useState } from 'react';
import { Modal } from 'react-native';

import { DiceStage } from '@/src/core/dice/DiceStage';
import { kv } from '@/src/core/storage/kv';
import type { Tournament } from '@/src/core/tournaments/api';

/** Rolls opened in this run of the app, so two screens holding the same tournament don't both roll. */
const rolling = new Set<string>();

/**
 * Your lives in a Lucky Lives tournament, rolled for you once when it starts (owner 2026-12-30). The server
 * has already rolled its three dice and stored the lives; this is how you learn the number: three dice you
 * throw yourself (DiceStage), which land on a throw that adds up to it. Once per tournament on a device,
 * and only while it's live.
 */
export function LivesRoll({ tournament: t, myId }: { tournament: Tournament | null | undefined; myId: number | null }) {
  const lives = t && myId !== null ? (t.entries.find((e) => e.userId === myId)?.lives ?? null) : null;
  const key = t && myId !== null && t.format === 'lucky_lives' && t.status === 'live' && lives !== null ? `lives-roll:${t.id}:${myId}` : null;
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (key === null || rolling.has(key) || kv.getString(key) !== null) return;
    rolling.add(key);
    setOpen(key);
  }, [key]);
  const close = () => {
    if (open !== null) kv.set(open, '1');
    setOpen(null);
  };
  if (open === null || lives === null || !t) return null;
  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={close}>
      <DiceStage title={t.title} lives={lives} onDone={close} />
    </Modal>
  );
}
