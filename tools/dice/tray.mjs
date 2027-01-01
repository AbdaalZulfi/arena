// Makes what the Lucky Lives dice in their tray are drawn from (apps/mobile/src/core/dice/tray.ts): the
// shapes modelled in Blender (model/lucky.glb, model/tray.glb) and a set of recorded throws. Run it after
// changing a model or the throw:
//   npm install, then node tray.mjs
// As with model.mjs, the app reads no .glb file: the shapes are unpacked here into short lists of whole
// numbers. Nothing in them has a picture: the dice and the tray are plain paints and a shade a point.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as CANNON from 'cannon-es';

const here = dirname(fileURLToPath(import.meta.url)), app = join(here, '..', '..', 'apps', 'mobile', 'src', 'core', 'dice');

// ---- The shapes ----

const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, READ = { 5121: ['readUInt8', 1], 5123: ['readUInt16LE', 2], 5125: ['readUInt32LE', 4], 5126: ['readFloatLE', 4] };
/** One model file as one list of points and, for each of its paints, its triangles. */
function unpack(file, paints) {
  const glb = readFileSync(join(here, 'model', file));
  if (glb.readUInt32LE(0) !== 0x46546c67 || glb.readUInt32LE(4) !== 2) throw new Error(file + ' is not a glTF 2 binary file');
  const jsonLength = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8')), bin = glb.subarray(20 + jsonLength + 8);
  const listOf = (n) => {
    const a = json.accessors[n], view = json.bufferViews[a.bufferView], size = SIZES[a.type], kind = READ[a.componentType];
    if (!kind || a.sparse) throw new Error(file + ' stores a list in a way this script does not read');
    const [read, bytes] = kind, step = view.byteStride ?? size * bytes, from = (view.byteOffset ?? 0) + (a.byteOffset ?? 0), out = [];
    const most = a.normalized ? 256 ** bytes - 1 : 1;
    for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out.push(bin[read](from + i * step + k * bytes) / most);
    return { size, out };
  };
  if (json.meshes.length !== 1) throw new Error(file + ' must be one mesh');
  const position = [], normal = [], shade = [], index = [], counts = [];
  for (const paint of paints) {
    const part = json.meshes[0].primitives.find((p) => json.materials[p.material].name === paint);
    if (!part) throw new Error(file + ' has no paint called ' + paint);
    const first = position.length / 3, at = listOf(part.attributes.POSITION).out, tint = part.attributes.COLOR_0 == null ? null : listOf(part.attributes.COLOR_0);
    position.push(...at); normal.push(...listOf(part.attributes.NORMAL).out);
    for (let i = 0; i < at.length / 3; i++) shade.push(tint ? tint.out[i * tint.size] : 1);
    const triangles = listOf(part.indices).out;
    index.push(...triangles.map((i) => i + first)); counts.push(triangles.length);
  }
  const reach = Math.max(...position.map(Math.abs)), points = position.length / 3;
  if (points > 65535) throw new Error(file + ' has too many points');
  const packed = (Kind, values) => Buffer.from(Kind.from(values).buffer).toString('base64');
  return {
    points, triangles: index.length / 3, counts, reach,
    // A place is whole 32,767ths of the reach, a direction whole 127ths, a shade whole 255ths.
    position: packed(Int16Array, position.map((v) => Math.round((v / reach) * 32767))),
    normal: packed(Int8Array, normal.map((v) => Math.round(Math.max(-1, Math.min(1, v)) * 127))),
    shade: shade.every((v) => v === 1) ? '' : packed(Uint8Array, shade.map((v) => Math.round(v * 255))),
    index: packed(Uint16Array, index),
  };
}
const die = unpack('lucky.glb', ['Onyx', 'Bone']), tray = unpack('tray.glb', ['Floor', 'Line', 'Rim', 'Carve', 'Spark']);
const written = (s) => `{
  points: ${s.points},
  reach: ${s.reach},
  counts: [${s.counts.join(', ')}],
  position: '${s.position}',
  normal: '${s.normal}',
  shade: '${s.shade}',
  index: '${s.index}',
}`;
writeFileSync(join(app, 'trayModel.ts'), `// Written by tools/dice/tray.mjs from tools/dice/model/lucky.glb and tray.glb. Do not edit: change a model and run it again.

/** A shape as whole numbers in base64: where each point is (three 16-bit numbers, 32,767 being \`reach\`), which way it faces (three 8-bit), how shut in it is (one 8-bit, or none), and its triangles as threes of points, \`counts\` of them for each paint in turn. */
export interface PackedShape { points: number; reach: number; counts: number[]; position: string; normal: string; shade: string; index: string }

/** The Lucky Lives die (${die.triangles} triangles): its body, then the marks cut into it. Skulls up and down, the 3 towards you, the 4 away, swords left and right. */
export const LUCKY_DIE: PackedShape = ${written(die)};

/** The tray (${tray.triangles} triangles): its floor, the lines in it, its rim, the swords of Arena's mark cut into the floor, and the mark's spark. */
export const TRAY: PackedShape = ${written(tray)};
`);
console.log('The die:', die.points, 'points,', die.triangles, 'triangles; the tray:', tray.points, 'points,', tray.triangles, 'triangles');

// ---- The throws: the dice let go from where they hang, high over the tray ----

const COUNT = 24, HALF = 0.75, HANG = 18, WALL = 6.85, SCALE = 1600;
// The same spots as the app's tray.ts.
const SPOTS = [[0.15, 1.55, -0.4], [-1.6, -0.75, 0.4], [1.5, -1.0, 0]];
const NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
// The same throws every run.
let seed = 20270101;
const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rnd = (a, b) => a + random() * (b - a);
const upOf = ([x, y, z], [qx, qy, qz, qw]) => { const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); return y + qw * ty + (qz * tx - qx * tz); };

/** One throw with real physics: three dice, the tray's floor and its rim as a ring of walls. Nothing when it is no good. */
function cast() {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -42, 0), allowSleep: true });
  world.solver.iterations = 14;
  const dieStuff = new CANNON.Material('die'), floorStuff = new CANNON.Material('floor'), rimStuff = new CANNON.Material('rim');
  world.addContactMaterial(new CANNON.ContactMaterial(dieStuff, floorStuff, { friction: 0.42, restitution: 0.34 }));
  world.addContactMaterial(new CANNON.ContactMaterial(dieStuff, rimStuff, { friction: 0.1, restitution: 0.5 }));
  world.addContactMaterial(new CANNON.ContactMaterial(dieStuff, dieStuff, { friction: 0.15, restitution: 0.42 }));
  const floor = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane(), material: floorStuff });
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(floor);
  for (let n = 0; n < 24; n++) {
    const round = (n / 24) * Math.PI * 2, wall = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane(), material: rimStuff });
    wall.position.set(WALL * Math.cos(round), 0, WALL * Math.sin(round));
    wall.quaternion.setFromEuler(0, Math.atan2(-Math.cos(round), -Math.sin(round)), 0);
    world.addBody(wall);
  }
  const hits = [], lastHit = [-1, -1, -1];
  let now = 0;
  const bodies = SPOTS.map(([x, y, z], i) => {
    const b = new CANNON.Body({ mass: 1, shape: new CANNON.Box(new CANNON.Vec3(HALF, HALF, HALF)), material: dieStuff, allowSleep: true, sleepSpeedLimit: 0.25, sleepTimeLimit: 0.35, linearDamping: 0.05, angularDamping: 0.08 });
    b.position.set(x, HANG + y, z);
    b.quaternion.setFromEuler(rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28));
    // Let go with a flick, so no two falls are alike.
    b.velocity.set(rnd(-3.5, 3.5), rnd(-2, 1.5), rnd(-3.5, 3.5));
    b.angularVelocity.set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14));
    b.addEventListener('collide', (hit) => {
      const speed = Math.abs(hit.contact.getImpactVelocityAlongNormal());
      if (speed > 1.2 && now - lastHit[i] > 0.05) { lastHit[i] = now; hits.push({ at: now, hard: Math.min(1, speed / 30), die: i, floor: hit.body === floor }); }
    });
    world.addBody(b);
    return b;
  });
  const frames = [];
  let asleep = false;
  for (let n = 0; n < 60 * 6 && !asleep; n++) {
    frames.push(bodies.map((b) => [b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]));
    world.step(1 / 120); now += 1 / 120; world.step(1 / 120); now += 1 / 120;
    asleep = bodies.every((b) => b.sleepState === CANNON.Body.SLEEPING);
  }
  if (!asleep) return null;
  const last = frames[frames.length - 1];
  for (const f of last) if (Math.max(...NORMALS.map((n) => upOf(n, f.slice(3)))) < 0.999 || f[1] > HALF + 0.03) return null;
  // Drop the moments they all lay still before they were called settled.
  const same = (a, b) => Math.abs(a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6]) > 0.99995 && Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2]) < 0.006;
  let end = frames.length - 1;
  while (end > 0 && frames[end - 1].every((f, i) => same(f, last[i]))) end--;
  frames.length = Math.min(frames.length, end + 3);
  if (frames.length < 90 || frames.length > 230) return null;
  return { frames, hits: hits.filter((h) => h.at < frames.length / 60) };
}
// As in throws.mjs: how many frames and knocks; each knock (when in ms, how hard, which die, plus 4 for the
// tray's floor); then for every frame and die where it is (in 1/${'1600'}) and how it is turned (in 1/32767).
function pack({ frames, hits }) {
  const bytes = Buffer.alloc(4 + hits.length * 4 + frames.length * 42);
  let at = bytes.writeUInt16LE(frames.length, 0);
  at = bytes.writeUInt16LE(hits.length, at);
  for (const h of hits) { at = bytes.writeUInt16LE(Math.round(h.at * 1000), at); at = bytes.writeUInt8(Math.round(h.hard * 255), at); at = bytes.writeUInt8(h.die + (h.floor ? 4 : 0), at); }
  for (const f of frames) for (const d of f) { for (let k = 0; k < 3; k++) at = bytes.writeInt16LE(Math.round(d[k] * SCALE), at); for (let k = 3; k < 7; k++) at = bytes.writeInt16LE(Math.round(d[k] * 32767), at); }
  return bytes.toString('base64');
}
const throws = [];
let tried = 0;
while (throws.length < COUNT && tried < 2000) { tried++; const t = cast(); if (t) throws.push(t); }
if (throws.length < COUNT) throw new Error('Only ' + throws.length + ' good throws');
const text = `// Recorded by tools/dice/tray.mjs. Do not edit: change the throw there and run it again.
/* eslint-disable */
/** ${COUNT} real throws of the three dice into their tray (frames at 60 a second, and their knocks), each packed as base64. */
export const TRAY_THROWS: string[] = [
${throws.map((t) => "  '" + pack(t) + "',").join('\n')}
];
`;
writeFileSync(join(app, 'trayThrows.ts'), text);
console.log('Recorded', COUNT, 'throws out of', tried, 'tried;', Math.round(text.length / 1024), 'KB; frames', Math.min(...throws.map((t) => t.frames.length)), 'to', Math.max(...throws.map((t) => t.frames.length)));
