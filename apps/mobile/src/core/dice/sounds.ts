import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

import type { Kind } from '@/src/core/dice/engine';
import { SOUND_FILES } from '@/src/core/dice/files';

export interface DiceSounds {
  /** The throw; `kind` is how the roll will end, so its last sound can be got ready. `tray`: the dice in their tray, which are let go (no toss) and have no neon to cut out. */
  toss: (kind: Kind, tray?: boolean) => void;
  /** 0 to 1: how hard the knock was. */
  knock: (strength: number) => void;
  down: () => void;
  tick: (n: number) => void;
  total: (kind: Kind) => void;
}

/**
 * The roll's sounds. Making a player is slow on Android (each is a whole media player with its own
 * session: about half a second for the dozen there used to be), so there are as few as will do, they are
 * made one at a time with a pause between, ahead of the dice opening when that is known to be coming
 * (`readySounds`), and they are kept while the dice are in use. Two players take the knocks in turn, since
 * knocks overlap; one plays the toss and later the neon cutting out; one waits with the roll's last sound.
 * A sound that isn't ready, or can't play, is skipped: it is never worth stopping the roll for.
 */
interface Players { first: AudioPlayer; knocks: AudioPlayer[]; ticks: AudioPlayer[]; last: AudioPlayer }

const SPACE_MS = 70, KEEP_MS = 45_000;
let players: Partial<Players> = {}, making: Promise<void> | null = null, letGo: ReturnType<typeof setTimeout> | null = null, turn = 0;
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Makes the players, a little at a time. Safe to call again and again. */
export function readySounds(): Promise<void> {
  if (letGo) { clearTimeout(letGo); letGo = null; }
  making ??= (async () => {
    const make = async (file: number): Promise<AudioPlayer> => { const p = createAudioPlayer(file); await pause(SPACE_MS); return p; };
    try {
      players.first = await make(SOUND_FILES.toss);
      players.knocks = [await make(SOUND_FILES.knock), await make(SOUND_FILES.knock)];
      players.last = await make(SOUND_FILES.total);
      players.ticks = [];
      for (const file of SOUND_FILES.ticks) players.ticks.push(await make(file));
    } catch { /* whatever was made still plays */ }
  })();
  return making;
}

/** The dice have closed: the players go once nobody has rolled for a while. */
export function restSounds(): void {
  if (letGo) clearTimeout(letGo);
  letGo = setTimeout(() => {
    const all = [players.first, ...(players.knocks ?? []), ...(players.ticks ?? []), players.last];
    players = {}; making = null; letGo = null;
    for (const p of all) try { p?.remove(); } catch { /* already gone */ }
  }, KEEP_MS);
}

const play = (p: AudioPlayer | undefined, volume: number): void => {
  if (!p) return;
  try { p.volume = volume; void p.seekTo(0).catch(() => undefined); p.play(); } catch { /* no sound this time */ }
};
const swap = (p: AudioPlayer | undefined, file: number): void => { try { p?.replace(file); } catch { /* keeps its old sound */ } };

export const diceSounds: DiceSounds = {
  toss: (kind, tray = false) => {
    if (!tray) play(players.first, 0.9);
    // While they tumble: the toss's player takes the sound of the neon cutting out, and the last sound is chosen.
    swap(players.last, kind === 'lucky' ? SOUND_FILES.lucky : kind === 'dud' ? SOUND_FILES.dud : SOUND_FILES.total);
    if (!tray) setTimeout(() => swap(players.first, SOUND_FILES.down), 450);
  },
  knock: (strength) => play(players.knocks?.[turn++ % 2], Math.min(1, 0.2 + strength * 0.8)),
  down: () => { play(players.first, 0.9); setTimeout(() => swap(players.first, SOUND_FILES.toss), 900); },
  tick: (n) => play(players.ticks?.[n], 1),
  total: () => play(players.last, 1),
};
