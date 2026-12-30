import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

import type { Kind } from '@/src/core/dice/engine';
import { SOUND_FILES } from '@/src/core/dice/files';

export interface DiceSounds {
  toss: () => void;
  /** 0 to 1: how hard the knock was. */
  knock: (strength: number) => void;
  down: () => void;
  tick: (n: number) => void;
  total: (kind: Kind) => void;
  release: () => void;
}

/** The roll's sounds, loaded ahead so each plays the moment it is called for. Knocks overlap, so they take turns on four players. */
export function loadSounds(): DiceSounds {
  const made: AudioPlayer[] = [];
  const player = (file: number): AudioPlayer => { const p = createAudioPlayer(file); made.push(p); return p; };
  const toss = player(SOUND_FILES.toss), down = player(SOUND_FILES.down), ticks = SOUND_FILES.ticks.map(player), knocks = [0, 1, 2, 3].map(() => player(SOUND_FILES.knock));
  const ends: Record<Kind, AudioPlayer> = { sum: player(SOUND_FILES.total), lucky: player(SOUND_FILES.lucky), dud: player(SOUND_FILES.dud) };
  // A sound that can't play is never worth stopping the roll for.
  const play = (p: AudioPlayer | undefined, volume: number): void => {
    if (!p) return;
    try { p.volume = volume; void p.seekTo(0).catch(() => undefined); p.play(); } catch { /* no sound this time */ }
  };
  let turn = 0;
  return {
    toss: () => play(toss, 0.9),
    knock: (strength) => play(knocks[turn++ % knocks.length], Math.min(1, 0.2 + strength * 0.8)),
    down: () => play(down, 0.9),
    tick: (n) => play(ticks[n], 1),
    total: (kind) => play(ends[kind], 1),
    release: () => { for (const p of made) try { p.remove(); } catch { /* already gone */ } },
  };
}
