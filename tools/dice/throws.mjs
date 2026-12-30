// Records the Lucky Lives dice throws: real throws of three dice, worked out once here with physics
// (cannon-es) and written into the app as recordings (apps/mobile/src/core/dice/throws.ts). The app plays
// one back and paints the faces to suit the lives the server dealt, so a phone never has to work a throw
// out. Run it after changing the throw or the table: npm install, then node throws.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as CANNON from 'cannon-es';

const here = dirname(fileURLToPath(import.meta.url)), out = join(here, '..', '..', 'apps', 'mobile', 'src', 'core', 'dice', 'throws.ts');
const COUNT = 24;

// The same die, hand and table as the app's engine.ts.
const SIZE = 0.86, HALF = SIZE / 2;
const HELD = [[-0.78, 1.75, 0.1], [0.78, 1.75, 0.1], [0, 1.55, 1.05]];
const NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

// The same throws every run, so a re-bake changes the file only when the throw itself changes.
let seed = 20261230;
const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rnd = (a, b) => a + random() * (b - a), flip = () => (random() < 0.5 ? -1 : 1);
// How far up a die's own axis points once the die is turned by q.
const upOf = (n, q) => { const [x, y, z] = n, { x: qx, y: qy, z: qz, w: qw } = q; const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); return y + qw * ty + (qz * tx - qx * tz); };

/** One throw: three rigid dice, gravity, a table and unseen walls. Nothing when it is no good. */
function cast() {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -30, 0) });
  world.allowSleep = true;
  world.defaultContactMaterial.restitution = 0.42;
  world.defaultContactMaterial.friction = 0.3;
  const wall = (x, z, rx, ry) => { const b = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() }); b.position.set(x, 0, z); b.quaternion.setFromEuler(rx, ry, 0); world.addBody(b); };
  wall(0, 0, -Math.PI / 2, 0); wall(-2.4, 0, 0, Math.PI / 2); wall(2.4, 0, 0, -Math.PI / 2); wall(0, -3.2, 0, 0); wall(0, 3.4, 0, Math.PI);
  const bodies = HELD.map((at) => {
    // Tossed up from the hand toward the middle of the table, so they meet there.
    const b = new CANNON.Body({ mass: 1, shape: new CANNON.Box(new CANNON.Vec3(HALF, HALF, HALF)), sleepSpeedLimit: 0.12, sleepTimeLimit: 0.2, angularDamping: 0.12 });
    b.quaternion.setFromEuler(rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28));
    b.position.set(at[0], at[1], at[2]);
    b.velocity.set((rnd(-0.7, 0.7) - at[0]) / 0.9 + rnd(-1, 1), rnd(7.5, 9.5), (rnd(-1.3, 0.2) - at[2]) / 0.9 + rnd(-1, 1));
    b.angularVelocity.set(rnd(9, 16) * flip(), rnd(6, 12) * flip(), rnd(9, 16) * flip());
    world.addBody(b);
    return b;
  });
  const frames = [], hits = [], lastHit = [-1, -1, -1], was = new CANNON.Vec3();
  let asleep = false;
  for (let n = 0; n < 60 * 7 && !asleep; n++) {
    const before = bodies.map((b) => b.velocity.clone());
    world.step(1 / 120); world.step(1 / 120);
    bodies.forEach((b, i) => {
      // Any sudden change of speed is a knock, on the table or on another die.
      b.velocity.vsub(before[i], was); was.y += 0.5;
      const jolt = was.length();
      if (jolt > 2.2 && n / 60 - lastHit[i] > 0.07) { lastHit[i] = n / 60; hits.push({ at: n / 60, hard: Math.min(1, jolt / 13), die: i }); }
    });
    frames.push(bodies.map((b) => [b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]));
    asleep = bodies.every((b) => b.sleepState === CANNON.Body.SLEEPING);
  }
  if (!asleep) return null;
  const last = frames[frames.length - 1];
  // Each must lie flat on the table, in view, not leaning on or sitting on another.
  for (const f of last) {
    const flat = Math.max(...NORMALS.map((n) => upOf(n, { x: f[3], y: f[4], z: f[5], w: f[6] })));
    if (flat < 0.999 || f[1] > HALF + 0.02 || Math.abs(f[0]) > 1.5 || f[2] > 1.3 || f[2] < -2.5) return null;
  }
  // Drop the moments they all lay still before the table called them settled.
  const same = (a, b) => Math.abs(a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6]) > 0.99995 && Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2]) < 0.004;
  let end = frames.length - 1;
  while (end > 0 && frames[end - 1].every((f, i) => same(f, last[i]))) end--;
  frames.length = Math.min(frames.length, end + 3);
  if (frames.length < 80 || frames.length > 260) return null;
  return { frames, hits };
}

// A recording as bytes: how many frames and knocks; each knock (when in ms, how hard, which die); then for
// every frame and die where it is (x, y, z in 1/2000) and how it is turned (a quaternion in 1/32767).
function pack({ frames, hits }) {
  const bytes = Buffer.alloc(4 + hits.length * 4 + frames.length * 3 * 14);
  let at = 0;
  at = bytes.writeUInt16LE(frames.length, at); at = bytes.writeUInt16LE(hits.length, at);
  for (const h of hits) { at = bytes.writeUInt16LE(Math.round(h.at * 1000), at); at = bytes.writeUInt8(Math.round(h.hard * 255), at); at = bytes.writeUInt8(h.die, at); }
  for (const f of frames) for (const d of f) { for (let k = 0; k < 3; k++) at = bytes.writeInt16LE(Math.round(d[k] * 2000), at); for (let k = 3; k < 7; k++) at = bytes.writeInt16LE(Math.round(d[k] * 32767), at); }
  return bytes.toString('base64');
}

const throws = [];
let tried = 0;
while (throws.length < COUNT) { tried++; const t = cast(); if (t) throws.push(t); }
const text = `// Recorded by tools/dice/throws.mjs. Do not edit: change the throw there and run it again.
/* eslint-disable */
/** ${COUNT} real throws of the three dice (frames at 60 a second, and their knocks), each packed as base64. */
export const THROWS: string[] = [
${throws.map((t) => "  '" + pack(t) + "',").join('\n')}
];
`;
writeFileSync(out, text);
console.log('Recorded', COUNT, 'throws out of', tried, 'tried;', Math.round(text.length / 1024), 'KB;', 'frames', Math.min(...throws.map((t) => t.frames.length)), 'to', Math.max(...throws.map((t) => t.frames.length)));
