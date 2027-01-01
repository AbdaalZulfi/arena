import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { bytesOf } from '@/src/core/dice/bytes';
import { BANK_RATE, TRAY_BANK } from '@/src/core/dice/trayBank';

/**
 * What a roll of the dice in their tray sounds like: one track, made for that throw while the dice still hang,
 * from the throw's own knocks and the times its marks are counted (owner 2027-01-01, of a player for each
 * sound: "out of place ... not really connecting"). On one track the sounds keep their
 * times to the millisecond, a quick run of knocks rings on instead of cutting itself off, and the phone has one
 * thing to start. What it still cannot help is starting a little late; `late` says by how much, and the scene
 * (tray.ts) waits for it while the dice are in the air.
 */
export type TraySound = keyof typeof TRAY_BANK;
/** The whole roll, a step down from how its sounds were made (owner 2027-01-01: "a little bit more quieter"). */
const QUIET = 0.7;

// Nobody has rolled for this long once the dice are put away: the player goes.
const KEEP_MS = 45_000;

/** One sound on the track: when (ms from letting go), which, how loud (1 as made) and how fast it is played (1 as made). */
export interface Note { at: number; sound: TraySound; loud: number; speed: number }

const SPARE_MS = 9; // of each frame, what may go on making a track
const bank: Partial<Record<TraySound, Int16Array>> = {};
const samples = (sound: TraySound): Int16Array => (bank[sound] ??= new Int16Array(bytesOf(TRAY_BANK[sound]).buffer));
const breathe = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

/** The notes as one .wav file's bytes, made a little at a time. Nothing if `stale` says it is no longer wanted. */
async function trackOf(notes: Note[], stale: () => boolean): Promise<Uint8Array<ArrayBuffer> | null> {
  let since = performance.now(), long = 0;
  const rest = async (): Promise<boolean> => { if (performance.now() - since > SPARE_MS) { await breathe(); since = performance.now(); } return stale(); };
  for (const note of notes) { long = Math.max(long, Math.ceil((note.at / 1000) * BANK_RATE + samples(note.sound).length / note.speed) + 1); if (await rest()) return null; }
  const mixed = new Float32Array(long);
  for (const note of notes) {
    const from = samples(note.sound), start = Math.round((note.at / 1000) * BANK_RATE), count = Math.floor((from.length - 1) / note.speed), loud = (note.loud * QUIET) / 32768;
    for (let n = 0; n < count; n++) { const at = n * note.speed, i = at | 0, a = from[i]!; mixed[start + n]! += loud * (a + (from[i + 1]! - a) * (at - i)); }
    if (await rest()) return null;
  }
  const bytes = new Uint8Array(44 + long * 2), v = new DataView(bytes.buffer), put = (at: number, s: string): void => { for (let n = 0; n < s.length; n++) bytes[at + n] = s.charCodeAt(n); };
  put(0, 'RIFF'); v.setUint32(4, 36 + long * 2, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, BANK_RATE, true); v.setUint32(28, BANK_RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, long * 2, true);
  const out = new Int16Array(bytes.buffer, 44);
  for (let n = 0; n < long; n++) {
    // Where several land at once it leans against the top softly and never goes over it.
    const x = mixed[n]!, size = Math.abs(x);
    out[n] = 32767 * (size < 0.7 ? x : Math.sign(x) * (0.7 + 0.29 * (1 - Math.exp(-(size - 0.7) / 0.29))));
    if ((n & 16383) === 16383 && (await rest())) return null;
  }
  return bytes;
}

let player: AudioPlayer | null = null, wanted = 0, loaded = false, startedAt = -1, address = '', slot = 0, level = 1, letGo: ReturnType<typeof setTimeout> | null = null;

const begin = (): void => {
  if (!player) return;
  try {
    player.volume = level;
    // Let go of before the track was ready: it joins where the dice are.
    const behind = performance.now() - startedAt;
    if (behind > 60) void player.seekTo(behind / 1000).catch(() => undefined);
    player.play();
  } catch { /* a roll without sound */ }
};

export const trayTrack = {
  /** How loud the rolls are from now on: 1 as made, 0 not at all. */
  loud(to: number): void { level = to; },
  /** Makes the next roll's track and has it waiting. A newer one takes its place. */
  ready(notes: Note[]): void {
    if (letGo) { clearTimeout(letGo); letGo = null; }
    const mine = ++wanted, stale = (): boolean => mine !== wanted;
    loaded = false; startedAt = -1;
    void (async () => {
      const bytes = await trackOf(notes, stale);
      if (!bytes) return;
      const was = address;
      if (Platform.OS === 'web') address = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
      else {
        // Two files in turn, so the one being played is never written to.
        const file = new File(Paths.cache, `dice-${(slot = 1 - slot)}.wav`);
        await file.write(bytes);
        address = file.uri;
      }
      if (stale()) return;
      // The last roll's sound may ring until now; a player that is playing would go straight on with the new track.
      if (player) { player.pause(); player.replace({ uri: address }); } else player = createAudioPlayer({ uri: address });
      if (Platform.OS === 'web' && was) URL.revokeObjectURL(was);
      loaded = true;
      if (startedAt >= 0) begin();
    })().catch((e: unknown) => { if (__DEV__) console.warn('[dice] no sound: ' + String(e)); });
  },
  play(): void { startedAt = performance.now(); if (loaded) begin(); },
  /** How many ms the sound is behind the moment it was started; null while that can't be told. */
  late(): number | null {
    if (!player || !loaded || startedAt < 0) return null;
    try { const at = player.currentTime * 1000; return at > 0 ? performance.now() - startedAt - at : null; } catch { return null; }
  },
  /** The dice are put away. */
  quiet(): void { wanted++; loaded = false; startedAt = -1; try { player?.pause(); } catch { /* quiet already */ } },
  /** The dice are gone from the screen: quiet now, and the player goes unless they come back soon. */
  rest(): void {
    trayTrack.quiet();
    if (letGo) clearTimeout(letGo);
    letGo = setTimeout(() => { letGo = null; try { player?.remove(); } catch { /* gone already */ } player = null; }, KEEP_MS);
  },
};
