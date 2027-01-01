// The sounds of the Lucky Lives dice in their tray (PLAN.md 3.9), made from nothing but tones and noise and
// written to apps/mobile/src/core/dice/trayBank.ts. Run it after changing a sound:
//   node traySounds.mjs [folder to also write each as a .wav, to listen to]
//
// The dice are solid and the tray is solid, so everything here is something being struck: a die on the tray's
// floor, a die on a die, a die on the rim, and for the count a wooden bar, like a marimba's. All of it stands in
// the same small room. The app lays these along one track for each throw (trayTrack.ts), so a throw's sounds
// keep the throw's own times and can ring over one another.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), RATE = 24000, TAU = Math.PI * 2;
let seed = 4711;
const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** `seconds` of silence to put things in. */
const silence = (seconds) => new Float64Array(Math.round(seconds * RATE));
/** Something struck rings at a few pitches, each dying away at its own pace: [pitch, seconds to a third, loudness, pitch it starts from]. */
function ring(out, at, modes, soft = 0.0006) {
  for (const [pitch, fade, loud, from = pitch] of modes) {
    let turn = 0;
    for (let n = Math.round(at * RATE), t = 0; n < out.length && t < fade * 8; n++, t += 1 / RATE) {
      turn += (TAU * (pitch + (from - pitch) * Math.exp(-t / 0.012))) / RATE;
      out[n] += loud * Math.sin(turn) * Math.exp(-t / fade) * Math.min(1, t / soft);
    }
  }
}
/** The touch itself: a breath of noise round one pitch. */
function touch(out, at, pitch, width, fade, loud) {
  const w = (TAU * pitch) / RATE, a = Math.sin(w) / (2 * width), b0 = a / (1 + a), a1 = (-2 * Math.cos(w)) / (1 + a), a2 = (1 - a) / (1 + a);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let n = Math.round(at * RATE), t = 0; n < out.length && t < fade * 8; n++, t += 1 / RATE) {
    const x = random() * 2 - 1, y = b0 * (x - x2) - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    out[n] += y * loud * Math.exp(-t / fade) * Math.min(1, t / 0.0004);
  }
}
/** The room: a few early echoes off near walls, each duller than the sound, the same for every sound. */
const WALLS = [[0.0071, 0.2], [0.0113, 0.16], [0.0179, 0.13], [0.0263, 0.1], [0.0371, 0.07], [0.0517, 0.05], [0.0689, 0.032]];
function room(dry) {
  const out = Float64Array.from(dry);
  for (const [late, loud] of WALLS) {
    const by = Math.round(late * RATE);
    let dull = 0;
    for (let n = by; n < out.length; n++) { dull += 0.32 * (dry[n - by] - dull); out[n] += dull * loud * 1.6; }
  }
  return out;
}

const floor = (k) => { const s = silence(0.24); ring(s, 0, [[132 * k, 0.045, 0.75, 210 * k], [292 * k, 0.04, 0.42], [468 * k, 0.028, 0.3], [845 * k, 0.014, 0.2], [1870 * k, 0.007, 0.15], [3080 * k, 0.005, 0.1]]); touch(s, 0, 1900, 0.7, 0.0035, 0.9); return s; };
const clack = (k) => { const s = silence(0.15); ring(s, 0, [[940 * k, 0.01, 0.22], [2130 * k, 0.011, 0.36], [3390 * k, 0.008, 0.26], [5240 * k, 0.005, 0.14]], 0.0003); touch(s, 0, 3600, 0.8, 0.002, 0.7); return s; };
const rim = () => { const s = silence(0.3); ring(s, 0, [[238, 0.05, 0.5, 280], [412, 0.055, 0.45], [694, 0.036, 0.3], [1190, 0.018, 0.18], [2600, 0.006, 0.1]]); touch(s, 0, 1500, 0.7, 0.003, 0.7); return s; };
/** A cloth over it: what is sharp is taken off, so nothing clicks (owner 2027-01-01: "subtle"). */
function felt(s, open) { let a = 0, b = 0; for (let n = 0; n < s.length; n++) { a += open * (s[n] - a); b += open * (a - b); s[n] = b; } return s; }
/** A wooden bar struck with a soft mallet. */
const bar = (out, at, pitch, loud, fade) => { ring(out, at, [[pitch, fade, loud], [pitch * 2, fade * 0.5, loud * 0.12], [pitch * 3.93, fade * 0.22, loud * 0.2], [pitch * 9.2, 0.012, loud * 0.06]], 0.002); touch(out, at, 1200, 0.8, 0.003, loud * 0.35); };
/** The tray answering: one deep knock under what is played. */
const deep = (out, at, loud) => ring(out, at, [[92, 0.13, loud, 150], [184, 0.1, loud * 0.5], [276, 0.06, loud * 0.35]], 0.002);
// The notes are all of one chord (G, B, D): the count climbs it and the total lands on it. A dud falls to the minor.
const G = 392, B = 493.9, D = 587.3;
const count = (pitch) => { const s = silence(0.75); bar(s, 0, pitch, 0.6, 0.15); ring(s, 0, [[146, 0.04, 0.35, 190]]); return s; };
const sum = () => { const s = silence(1.5); deep(s, 0, 0.8); bar(s, 0, G, 0.42, 0.26); bar(s, 0.012, D, 0.36, 0.28); bar(s, 0.024, G * 2, 0.42, 0.3); return s; };
const lucky = () => { const s = silence(1.9); deep(s, 0, 0.8); [G, B, D, G * 2, B * 2, D * 2].forEach((p, n) => bar(s, n * 0.07, p, 0.36 + n * 0.02, 0.26)); deep(s, 0.42, 0.6); [G, D, G * 2].forEach((p) => bar(s, 0.42, p, 0.26, 0.34)); return s; };
const dud = () => { const s = silence(1.4); deep(s, 0, 0.9); [[0, G], [0.15, 311.1], [0.3, 261.6]].forEach(([at, p]) => bar(s, at, p, 0.45, 0.13)); deep(s, 0.3, 0.9); return s; };

// name: [the sound, how loud its loudest moment is]
const SOUNDS = {
  floor0: [floor(1), 0.34], floor1: [floor(1.07), 0.34], floor2: [floor(0.94), 0.34],
  clack0: [clack(1), 0.15], clack1: [clack(1.09), 0.15], rim: [rim(), 0.24],
  count0: [count(G), 0.16], count1: [count(B), 0.16], count2: [count(D), 0.16],
  sum: [sum(), 0.24], lucky: [lucky(), 0.28], dud: [dud(), 0.24],
};
const lines = [], folder = process.argv[2];
let total = 0;
for (const [name, [dry, peak]] of Object.entries(SOUNDS)) {
  const s = room(felt(dry, /floor|clack|rim/.test(name) ? 0.34 : 0.5)), loudest = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0), bytes = Buffer.alloc(s.length * 2), tail = Math.round(0.02 * RATE);
  s.forEach((v, n) => bytes.writeInt16LE(Math.round((v / loudest) * peak * Math.min(1, (s.length - n) / tail) * 32767), n * 2));
  lines.push(`  ${name}: '${bytes.toString('base64')}',`);
  total += bytes.length;
  if (folder) { mkdirSync(folder, { recursive: true }); const head = Buffer.alloc(44); head.write('RIFF', 0); head.writeUInt32LE(36 + bytes.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(bytes.length, 40); writeFileSync(join(folder, name + '.wav'), Buffer.concat([head, bytes])); }
}
writeFileSync(join(here, '..', '..', 'apps', 'mobile', 'src', 'core', 'dice', 'trayBank.ts'), `// Written by tools/dice/traySounds.mjs. Do not edit: change a sound there and run it again.
/* eslint-disable */
/** How many samples a second. */
export const BANK_RATE = ${RATE};
/** Each sound of the dice in their tray, as 16-bit samples in base64. */
export const TRAY_BANK = {
${lines.join('\n')}
};
`);
console.log(Object.keys(SOUNDS).length, 'sounds,', Math.round(total / 1024), 'KB of samples');
