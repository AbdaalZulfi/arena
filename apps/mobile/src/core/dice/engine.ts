import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';

import { lightOf, patchesOf, type FaceArt } from '@/src/core/dice/marks';
import { DIE_MODEL } from '@/src/core/dice/model';
import { makeTable } from '@/src/core/dice/table';
import { THROWS } from '@/src/core/dice/throws';

/**
 * The Lucky Lives dice (PLAN.md 3.9): three dice thrown with real physics, which light up one by one and
 * add up to your lives. This file is the scene and nothing else: three.js draws it on whatever graphics
 * context it is handed (expo-gl in the Android app, a canvas on the web). The screen around it (the words,
 * the button, sound and haptics) is DiceStage, which listens to `events`.
 *
 * The dice are fair: each has two skulls and a 3 (all worth 3), a 4 and two faces of swords (all worth 4).
 * Added up that is 9 to 12; three skulls is the dud (7) and three swords the lucky roll (14). The server
 * has already rolled (Bracket.livesOf); here the dice are told to show a throw that adds up to its number.
 *
 * It is built the way a game builds dice, to open at once and run smoothly on a phone (owner 2026-12-30):
 * the throws were worked out ahead and are played back (throws.ts, recorded by tools/dice), with the faces
 * painted to suit the result; every surface comes from a few sheets of pictures, so a die is one draw; the
 * table (table.ts) is one matte surface that works out its own engraving, shadows and glow as it is drawn.
 * There is no reflection (owner 2026-12-31): the dice are seen small, from high over the table and far back.
 *
 * The same three dice also lie on a table under a page (the Play tab, owner 2026-12-31: "one die as the role
 * die" and the players' names on the others). What those carry is only known in the app, so their faces are
 * the sheet's blank one and each mark is laid on as patches of the icon and letter sheets (marks.ts): `table`
 * dresses them, `rollTable` throws them to end on what was drawn.
 *
 * The scene has two looks (`look`). By night it is as above. By day (the Play tab in the light theme, owner
 * 2026-12-31: "in light mode the Play tab remains dark", "make the die a different colour") the table is the
 * page, the dice are pale stone and their marks are ink: grey while they roll, the colour of what was rolled
 * once they lie. The dice only change colours; the table by day is a second plain surface (table.ts), drawn
 * once ahead like everything else, so changing the look builds nothing. All of it exists only where there is
 * a day (the light theme): the dark theme draws exactly what it drew.
 *
 * A second die can stand in for the block (`model`): the one modelled in Blender (model.ts, tools/dice/model),
 * which the owner is trying from Settings beside the app's own. It is made the first time it is asked for.
 */

export type Mark = 'skull' | 'three' | 'four' | 'swords';
export type Kind = 'sum' | 'dud' | 'lucky';

/** The baked sheets (tools/dice), on the graphics chip: each holds the four marks and the edge wear, three tiles by two. */
export interface DicePictures {
  faces: THREE.Texture;
  glow: THREE.Texture;
  halo: THREE.Texture;
  depth: THREE.Texture;
  rough: THREE.Texture;
  table: THREE.Texture;
  /** The arena ring engraved in the table, white on black. */
  ring: THREE.Texture;
  /** What a table's dice carry, as patches: the role icons, and the letters of a name (tools/dice/atlas.js). */
  icons: THREE.Texture;
  letters: THREE.Texture;
}

/** The Blender die's own pictures (tools/dice/model.mjs): its colour, its bumps, and one of occlusion, roughness and metal. */
export interface ModelPictures { colour: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture }

/** The day look's colours, from the app's light theme: the page, its text, and a role's colour as it is written on the page. */
export interface DayLook { page: string; ink: string; line: (fill: string) => string }

/** What happens during a roll, as it happens, for the screen around the dice to sound, buzz and write. */
export interface DiceEvents {
  /** A table's dice are thrown: the dice in the order they will light. */
  thrown?: (order: number[]) => void;
  /** They are thrown; how this roll will end comes with it. */
  toss: (kind: Kind) => void;
  /** A die knocked the table or another die; 0 to 1. */
  knock: (strength: number) => void;
  /** They have settled and all the neon cuts out. */
  dark: () => void;
  /** The nth die (0 to 2, left to right) lit; what each lit die is worth so far. */
  lit: (n: number, worths: number[]) => void;
  total: (kind: Kind, lives: number) => void;
  /** The roll is over: time for OK. */
  over: () => void;
}

export interface Dice {
  /** Draw one frame; `now` in milliseconds. */
  frame: (now: number) => void;
  resize: (width: number, height: number) => void;
  /** Throw them. Nothing happens while a roll is running. */
  roll: (now: number) => void;
  /** Back in the hand, waiting for a tap. `gather`: from where they lie, the camera coming back with them (a table's dice after a roll). */
  hold: (now: number, gather?: boolean) => void;
  /** What the next roll is to add up to (null: three fair dice). The scene outlives one roll. */
  ask: (lives: number | null) => void;
  /** Dress the dice for a table: what each of the three can show (the third hangs in front). Null: the lives marks again. Follow it with `hold`. */
  table: (dice: FaceArt[][] | null) => void;
  /** Throw a table's dice to end on these three. The one in front lights first, then the others from left to right. */
  rollTable: (shows: FaceArt[], now: number) => void;
  /** By day (if the scene was given a day look) or by night. Follow it with `hold`. */
  look: (day: boolean) => void;
  /** The Blender die in place of the block (with its pictures), or the block again (null). Follow it with `hold`. */
  model: (pictures: ModelPictures | null) => void;
  /** Sets the picture's middle this many of its pixels right of the screen's (a side panel takes the left). */
  shift: (x: number) => void;
  /**
   * Getting ready, a piece at a time: each step draws one kind of thing for the first time, which is when
   * the graphics chip builds what it needs to draw it. Run one a frame, ahead of showing the dice, and the
   * wait is spread thin and over before anyone looks.
   */
  warm: (() => void)[];
}

// A die's six faces in three.js order (right, left, top, bottom, front, back). Like a real die's, they pair
// off across it (owner 2026-12-30): skull opposite skull, swords opposite swords, the 3 opposite the 4.
const FACES: Mark[] = ['skull', 'skull', 'swords', 'swords', 'three', 'four'], LOW: Mark[] = ['skull', 'skull', 'three'], HIGH: Mark[] = ['four', 'swords', 'swords'];
const PAIRS: [Mark, Mark][] = [['skull', 'skull'], ['swords', 'swords'], ['three', 'four']];

/** A die's faces laid out so that face `up` carries `mark`, with every pair still opposite. */
function laidOut(up: number, mark: Mark): Mark[] {
  const axis = Math.floor(up / 2), mine = PAIRS.find((pair) => pair.includes(mark))!, rest = PAIRS.filter((pair) => pair !== mine).sort(() => Math.random() - 0.5);
  const faces: Mark[] = [];
  for (let a = 0; a < 3; a++) {
    const pair = a === axis ? mine : rest.pop()!;
    // Which way round the 3 and the 4 go: as the throw needs on its own axis, either way on another.
    const swap = a === axis ? pair[up % 2] !== mark : Math.random() < 0.5;
    faces.push(swap ? pair[1] : pair[0], swap ? pair[0] : pair[1]);
  }
  return faces;
}
const WORTH: Record<Mark, number> = { skull: 3, three: 3, four: 4, swords: 4 };
// The league's neon for the numbers, ember for the skull, white-hot for the swords.
const NEON = 0x1e9bff, EMBER = 0xff4a3d, WHITE = 0xcfe0ff, BG = 0x05070d;
const TIER: Record<Mark, number> = { skull: EMBER, three: NEON, four: NEON, swords: WHITE };
// What a die throws on the table while it waits, showing all its marks at once: a pale light of no one colour.
const PALE = 0x9db8ff;
const PAINT: Record<Kind, number> = { sum: NEON, dud: EMBER, lucky: WHITE };

const SIZE = 0.86, HALF = SIZE / 2, BEVEL = 0.03, CUT = 0.12, BODY = 0x2f3644;
// By day the dice are pale stone.
const BONE = 0xf3efe6;
// A cube's six faces in three.js order, and for each which way its picture's top points.
const NORMALS = ([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const).map((v) => new THREE.Vector3(...v));
const TOPS = ([[0, 1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, 1, 0]] as const).map((v) => new THREE.Vector3(...v));
const SLOW = 0.42, STRETCH = 3.2, DARK = 560, GAP = 400, SUM = 330; // slow last turn; a dark beat; the dice light one by one; then the total
const HOME = new THREE.Vector3(0, 11, 9.4), HOME_LOOK = new THREE.Vector3(0, 0, 0.9), HELD_LOOK = new THREE.Vector3(0, 0, 0.05);
// While they wait the camera stands high over the table and far back (owner 2026-12-31: "the dice are a bit big",
// "not right in my face"): it looks down at this slant on a stretch of table this many units to each side of
// the middle (and no less than HELD_TALL up and down, on a wide screen), so the whole ring is in view.
const HELD_TILT = (62 * Math.PI) / 180, HELD_HALF = 3.7, HELD_TALL = 4.6;
const HELD = [new THREE.Vector3(-0.78, 1.75, 0.1), new THREE.Vector3(0.78, 1.75, 0.1), new THREE.Vector3(0, 1.55, 1.05)];
// In the hand each die stands on a corner and spins about its own axis, like a top (owner 2026-12-30): each with
// its own lean, its own speed (radians a second) and its own way round.
const ON_CORNER = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 1, 1).normalize(), new THREE.Vector3(0, 1, 0));
const LEAN = [new THREE.Euler(-0.12, 0, 0.14), new THREE.Euler(0.14, 0, 0.1), new THREE.Euler(0.1, 0, -0.08)].map((e) => new THREE.Quaternion().setFromEuler(e));
const TURN = [1.35, -1.6, 1.15], AXIS = new THREE.Vector3(0, 1, 0);

interface Hit { at: number; hard: number; die: number }
interface End { q: THREE.Quaternion; up: number; at: THREE.Vector3 }
/** A recorded throw: `count` frames at 60 a second, seven numbers for each die in each (where it is, how it is turned). */
interface Throw { count: number; poses: Float32Array; hits: Hit[]; ends: End[] }

const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!;
const clamp = (t: number): number => Math.max(0, Math.min(1, t));
const outQuad = (t: number): number => 1 - (1 - t) * (1 - t);
const inOut = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** A throw of three faces that adds up to these lives; with no lives asked, three fair dice. */
function showing(lives: number | null): Mark[] {
  if (lives === null) return [pick(FACES), pick(FACES), pick(FACES)];
  if (lives <= 7) return ['skull', 'skull', 'skull'];
  if (lives >= 14) return ['swords', 'swords', 'swords'];
  const highs = Math.max(0, Math.min(3, lives - 9)), set = [0, 1, 2].map((n) => (n < highs ? pick(HIGH) : pick(LOW)));
  // Three of a kind would be the dud or the lucky roll, which this is not.
  if (set.every((m): boolean => m === 'skull')) set[0] = 'three';
  if (set.every((m): boolean => m === 'swords')) set[0] = 'four';
  return set.sort(() => Math.random() - 0.5);
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function bytesOf(text: string): Uint8Array {
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0, out = new Uint8Array((text.length / 4) * 3 - pad);
  for (let n = 0, at = 0; n < text.length; n += 4) {
    const word = (B64.indexOf(text[n]!) << 18) | (B64.indexOf(text[n + 1]!) << 12) | ((B64.indexOf(text[n + 2]!) & 63) << 6) | (B64.indexOf(text[n + 3]!) & 63);
    if (at < out.length) out[at++] = word >> 16;
    if (at < out.length) out[at++] = (word >> 8) & 255;
    if (at < out.length) out[at++] = word & 255;
  }
  return out;
}

let lastThrow = -1;
/**
 * One of the recorded throws (tools/dice/throws.mjs), not the one before. Half the time it is played in a
 * mirror, left for right, which is as real a throw and doubles how many there are to see.
 */
function recorded(): Throw {
  let n = Math.floor(Math.random() * THROWS.length);
  if (n === lastThrow) n = (n + 1) % THROWS.length;
  lastThrow = n;
  const bytes = bytesOf(THROWS[n]!), v = new DataView(bytes.buffer), count = v.getUint16(0, true), knocks = v.getUint16(2, true), mirror = Math.random() < 0.5;
  // In the mirror the left and right dice change places, so each still leaves from its own side of the hand.
  const other = (die: number): number => (mirror && die < 2 ? 1 - die : die);
  const hits: Hit[] = [];
  for (let k = 0; k < knocks; k++) hits.push({ at: v.getUint16(4 + k * 4, true) / 1000, hard: v.getUint8(6 + k * 4) / 255, die: other(v.getUint8(7 + k * 4)) });
  const poses = new Float32Array(count * 21), from = 4 + knocks * 4;
  for (let f = 0; f < count; f++) for (let die = 0; die < 3; die++) {
    const at = from + (f * 3 + other(die)) * 14, o = (f * 3 + die) * 7;
    for (let k = 0; k < 3; k++) poses[o + k] = v.getInt16(at + k * 2, true) / 2000;
    for (let k = 3; k < 7; k++) poses[o + k] = v.getInt16(at + k * 2, true) / 32767;
    if (mirror) { poses[o] = -poses[o]!; poses[o + 4] = -poses[o + 4]!; poses[o + 5] = -poses[o + 5]!; }
  }
  const ends = [0, 1, 2].map((die): End => {
    const o = ((count - 1) * 3 + die) * 7, q = new THREE.Quaternion(poses[o + 3], poses[o + 4], poses[o + 5], poses[o + 6]).normalize();
    const ups = NORMALS.map((axis) => axis.clone().applyQuaternion(q).y);
    return { q, up: ups.indexOf(Math.max(...ups)), at: new THREE.Vector3(poses[o], poses[o + 1], poses[o + 2]) };
  });
  return { count, poses, hits, ends };
}

// Where each mark sits on a sheet (three tiles by two, the top row first); the edge wear is the fifth tile.
const TILE: Record<Mark, number> = { skull: 0, three: 1, four: 2, swords: 3 }, EDGE = 4, BLANK = 5;
/** How many patches a die can carry: six faces of a twelve-letter name. */
const PATCHES = 72;
/** A place on a tile (0 to 1 each way, v up) as a place on the sheet. */
const onSheet = (tile: number, u: number, v: number, into: Float32Array, at: number): void => { into[at] = ((tile % 3) + u) / 3; into[at + 1] = (1 - Math.floor(tile / 3) + v) / 2; };
/** A place on a face's picture after the picture is turned by quarter turns about its middle (as three.js turns a texture). */
const turned = (u: number, v: number, quarters: number): [number, number] => {
  const c = [1, 0, -1, 0][quarters & 3]!, s = [0, 1, 0, -1][quarters & 3]!;
  return [c * (u - 0.5) + s * (v - 0.5) + 0.5, -s * (u - 0.5) + c * (v - 0.5) + 0.5];
};

/** The die's shape, and for each of its points which face it belongs to and where on that face's picture it lies. */
interface Shape { position: THREE.BufferAttribute; normal: THREE.BufferAttribute; colour: THREE.BufferAttribute; face: Int8Array; place: Float32Array; count: number }

/** The shape: one solid block, flat faces, a crisp bevel on every edge and the eight corners cut off. */
function dieShape(): Shape {
  const pts: THREE.Vector3[] = [], e = [HALF, HALF - BEVEL, HALF - CUT];
  for (const [a, b, c] of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) pts.push(new THREE.Vector3(sx * e[a]!, sy * e[b]!, sz * e[c]!));
  const hull = new ConvexGeometry(pts), pos = hull.getAttribute('position'), nor = hull.getAttribute('normal'), count = pos.count;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), colour = new Float32Array(count * 3), face = new Int8Array(count), place = new Float32Array(count * 2);
  // The cut corners take the knocks most of all, so they are rubbed a shade paler than the body.
  const body = new THREE.Color(BODY), pale = new THREE.Color(0x3d4553), rubbed = [pale.r / body.r, pale.g / body.g, pale.b / body.b];
  const v = new THREE.Vector3(), n = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), frac = (x: number): number => x - Math.floor(x);
  for (let tri = 0; tri < count; tri += 3) {
    n.fromBufferAttribute(nor, tri);
    const f = NORMALS.findIndex((axis) => axis.dot(n) > 0.999), corner = f < 0 && [n.x, n.y, n.z].filter((c) => Math.abs(c) > 0.1).length === 3;
    if (f >= 0) { u.crossVectors(TOPS[f]!, NORMALS[f]!); w.copy(TOPS[f]!); } else { u.crossVectors(Math.abs(n.y) < 0.9 ? TOPS[0]! : NORMALS[0]!, n).normalize(); w.crossVectors(n, u); }
    // A bevel or a corner wears a patch of the edge sheet, each its own so that no two wear alike.
    const du = frac(Math.sin(n.x * 12.9 + n.y * 78.2 + n.z * 37.7) * 43758.5), dv = frac(Math.sin(n.x * 93.9 + n.y * 67.3 + n.z * 11.1) * 24634.6);
    for (let k = 0; k < 3; k++) {
      const at = tri + k;
      v.fromBufferAttribute(pos, at);
      position.set([v.x, v.y, v.z], at * 3); normal.set([n.x, n.y, n.z], at * 3); colour.set(corner ? rubbed : [1, 1, 1], at * 3);
      face[at] = f;
      if (f >= 0) place.set([v.dot(u) / SIZE + 0.5, v.dot(w) / SIZE + 0.5], at * 2);
      else place.set([0.5 + (v.dot(u) / SIZE) * 0.5 + (du - 0.5) * 0.4, 0.5 + (v.dot(w) / SIZE) * 0.5 + (dv - 0.5) * 0.4], at * 2);
    }
  }
  hull.dispose();
  return { position: new THREE.BufferAttribute(position, 3), normal: new THREE.BufferAttribute(normal, 3), colour: new THREE.BufferAttribute(colour, 3), face, place, count };
}

/**
 * The Blender die (model.ts): its points, which way each faces and which way its picture runs across it, so
 * its bumps need no working out as it is drawn. It is the block's size and its faces lie where the block's do.
 */
function modelBody(): THREE.BufferGeometry {
  const signed = (text: string): Int16Array => new Int16Array(bytesOf(text).buffer), n = DIE_MODEL.points;
  const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), tangent = new Float32Array(n * 4), uv = new Float32Array(n * 2);
  signed(DIE_MODEL.position).forEach((v, i) => { position[i] = (v / 32767) * HALF; });
  signed(DIE_MODEL.normal).forEach((v, i) => { normal[i] = v / 32767; });
  signed(DIE_MODEL.tangent).forEach((v, i) => { tangent[i] = v / 32767; });
  new Uint16Array(bytesOf(DIE_MODEL.uv).buffer).forEach((v, i) => { uv[i] = v / 65535; });
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.BufferAttribute(position, 3)); body.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  body.setAttribute('tangent', new THREE.BufferAttribute(tangent, 4)); body.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  body.setIndex(new THREE.BufferAttribute(new Uint16Array(bytesOf(DIE_MODEL.index).buffer), 1));
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(), SIZE);
  return body;
}

/** The light each mark throws around itself: a soft sheet lying just over each face, wider than the die. Four points a face. */
function haloShape(): { position: THREE.BufferAttribute; index: number[] } {
  const position = new Float32Array(6 * 4 * 3), index: number[] = [], h = SIZE * 0.95, p = new THREE.Vector3(), u = new THREE.Vector3();
  NORMALS.forEach((n, f) => {
    u.crossVectors(TOPS[f]!, n);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => { p.copy(n).multiplyScalar(HALF + 0.012).addScaledVector(u, a! * h).addScaledVector(TOPS[f]!, b! * h); position.set([p.x, p.y, p.z], (f * 4 + k) * 3); });
    index.push(f * 4, f * 4 + 1, f * 4 + 2, f * 4, f * 4 + 2, f * 4 + 3);
  });
  return { position: new THREE.BufferAttribute(position, 3), index };
}
const HALO_PLACE = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;

/** How brightly a die's top face and its other faces glow; the die's own materials read these. */
interface Levels { top: { value: number }; rest: { value: number } }
/** Lets one material light a die's top face apart from the rest: each point says whether it is on the top (`lit`). */
function litBy<M extends THREE.Material>(material: M, levels: Levels, after: string, line: string): M {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTop = levels.top; shader.uniforms.uRest = levels.rest;
    shader.vertexShader = 'attribute float lit;\nvarying float vLit;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit;');
    shader.fragmentShader = 'uniform float uTop;\nuniform float uRest;\nvarying float vLit;\n' + shader.fragmentShader.replace(after, after + '\n' + line);
  };
  material.customProgramCacheKey = () => after;
  return material;
}

interface Die {
  mesh: THREE.Mesh;
  /** The block: its shape and its surface, which the mesh wears unless the Blender die stands in. */
  body: THREE.BufferGeometry; skin: THREE.MeshStandardMaterial;
  /** The halos over its faces. */
  shine: THREE.Mesh;
  /** The colour it throws on the table under it. */
  cast: number;
  /** Where each point of the die and of its halos looks on the sheets, and whether it is on the top face. */
  uv: THREE.BufferAttribute; lit: THREE.BufferAttribute; haloUv: THREE.BufferAttribute; haloLit: THREE.BufferAttribute; haloGain: THREE.BufferAttribute;
  glow: Levels;
  halo: Levels;
  shows: Mark[];
  /** On a table: what each face carries in place of a lives mark, laid on as patches. */
  art: FaceArt[] | null;
  patch: THREE.Mesh;
  patchAt: THREE.BufferAttribute; patchUv: THREE.BufferAttribute; patchTint: THREE.BufferAttribute; patchLit: THREE.BufferAttribute; patchSheet: THREE.BufferAttribute;
  /** It lights a little less: a name is many thin lines close together, and its letters must stay apart. */
  dim: boolean;
  up: number;
  turn: number;
}

interface Roll {
  cast: Throw;
  shows: Mark[];
  kind: Kind;
  lives: number;
  /** A table's roll: no worths to add up. */
  table: boolean;
  /** What everything that glows with the total is painted. */
  paint: number;
  order: number[];
  hits: Hit[];
  simS: number;
  slowFrom: number;
  restMs: number;
  strikes: number[];
  total: number;
  reach: number;
  centre: THREE.Vector3;
  t0: number;
  camFrom: THREE.Vector3;
  lookFrom: THREE.Vector3;
  startP: THREE.Vector3[];
  startQ: THREE.Quaternion[];
  knocked: number;
  dark: boolean;
  lit: number;
  summed: boolean;
  over: boolean;
  fired: boolean;
}

export function createDice(renderer: THREE.WebGLRenderer, pictures: DicePictures, opts: { width: number; height: number; lives: number | null; still: boolean; events: DiceEvents; day?: DayLook | null }): Dice {
  const { events, still } = opts;
  let asked = opts.lives;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 40, 70);
  const camera = new THREE.PerspectiveCamera(32, opts.width / opts.height, 0.1, 80);

  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(-3, 8, 3.5);
  const rim = new THREE.DirectionalLight(0x9db8ff, 1.5);
  rim.position.set(4, 3, -5);
  const sky = new THREE.HemisphereLight(0xb9c8e6, 0x0b0f18, 0.7);
  scene.add(key, rim, sky);

  const shape = dieShape(), halos = haloShape();

  // The table the dice stand on, which also draws their shadows and the light each throws under itself.
  const table = makeTable({ stone: pictures.table, ring: pictures.ring, key, solid: shape.position, count: 3, page: opts.day?.page });
  const floor = table.floor;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96), new THREE.MeshBasicMaterial({ color: NEON, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  ring.rotation.x = -Math.PI / 2;
  scene.add(floor, ring);
  ring.renderOrder = 2;

  // What a table's dice carry is laid on their blank faces as patches of the icon and letter sheets: one more
  // draw a die. A patch's red is its neon tube and glow, its green the tube's hot core, its blue how deep the
  // cut is; so in one go it adds its light and darkens the face under it.
  // By day a patch is ink instead: its tube's width, grey while its face is unlit and its own colour when lit.
  // That is only built into the program where there is a day (the light theme): the dark theme draws what it always drew.
  const daylight = { value: 0 };
  const patchLook = (levels: Levels): THREE.ShaderMaterial => new THREE.ShaderMaterial({
    uniforms: { tIcons: { value: pictures.icons }, tLetters: { value: pictures.letters }, uTop: levels.top, uRest: levels.rest, uDay: daylight },
    vertexShader: 'attribute float lit;\nattribute float sheet;\nattribute vec3 tint;\nvarying vec2 vAt;\nvarying float vLit;\nvarying float vSheet;\nvarying vec3 vTint;\nvoid main() {\n\tvAt = uv; vLit = lit; vSheet = sheet; vTint = tint;\n\tgl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );\n}',
    fragmentShader: 'uniform sampler2D tIcons;\nuniform sampler2D tLetters;\nuniform float uTop;\nuniform float uRest;\nuniform float uDay;\nvarying vec2 vAt;\nvarying float vLit;\nvarying float vSheet;\nvarying vec3 vTint;\nvoid main() {\n\tvec3 m = vSheet < 0.5 ? texture2D( tIcons, vAt ).rgb : texture2D( tLetters, vAt ).rgb;\n\tfloat level = mix( uRest, uTop, vLit );\n\tgl_FragColor = vec4( ( vTint * m.r * ( 0.4 + 0.75 * m.r ) + mix( vTint, vec3( 1.0 ), 0.84 ) * m.g * m.g ) * level, m.b * 0.85 );\n\t#include <tonemapping_fragment>\n\t#include <colorspace_fragment>' + (opts.day ? '\n\tif ( uDay > 0.5 ) {\n\t\tfloat lit = clamp( level, 0.0, 1.0 ), ink = smoothstep( 0.22, 0.6, m.r ) * mix( 0.5, 1.0, lit );\n\t\tgl_FragColor = vec4( mix( vec3( 0.52, 0.55, 0.6 ), vTint, lit ) * ink, ink );\n\t}' : '') + '\n}',
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const patchIndex: number[] = [];
  for (let n = 0; n < PATCHES; n++) patchIndex.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3);

  // A die is one shape drawn once: its faces, bevels and corners all look into the same sheets. Each die
  // has its own say on where its faces look (which mark, turned which way) and how brightly they glow.
  const dice: Die[] = [0, 1, 2].map(() => {
    const glow: Levels = { top: { value: 0.95 }, rest: { value: 0.95 } }, halo: Levels = { top: { value: 0.95 }, rest: { value: 0.95 } };
    const uv = new THREE.BufferAttribute(new Float32Array(shape.count * 2), 2), lit = new THREE.BufferAttribute(new Float32Array(shape.count), 1);
    const body = new THREE.BufferGeometry();
    body.setAttribute('position', shape.position); body.setAttribute('normal', shape.normal); body.setAttribute('color', shape.colour); body.setAttribute('uv', uv); body.setAttribute('lit', lit);
    body.boundingSphere = new THREE.Sphere(new THREE.Vector3(), SIZE);
    const skin = litBy(new THREE.MeshStandardMaterial({ color: BODY, vertexColors: true, map: pictures.faces, roughness: 1, roughnessMap: pictures.rough, metalness: 0.08, bumpMap: pictures.depth, bumpScale: 5, emissive: 0xffffff, emissiveMap: pictures.glow }), glow, '#include <emissivemap_fragment>', 'totalEmissiveRadiance *= mix(uRest, uTop, vLit);');
    const haloUv = new THREE.BufferAttribute(new Float32Array(48), 2), haloLit = new THREE.BufferAttribute(new Float32Array(24), 1), haloGain = new THREE.BufferAttribute(new Float32Array(72), 3);
    const around = new THREE.BufferGeometry();
    around.setAttribute('position', halos.position); around.setAttribute('uv', haloUv); around.setAttribute('lit', haloLit); around.setAttribute('color', haloGain); around.setIndex(halos.index);
    around.boundingSphere = new THREE.Sphere(new THREE.Vector3(), SIZE * 1.7);
    const shine = litBy(new THREE.MeshBasicMaterial({ map: pictures.halo, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), halo, '#include <color_fragment>', 'diffuseColor.rgb *= mix(uRest, uTop, vLit);');
    const mesh = new THREE.Mesh(body, skin), over = new THREE.Mesh(around, shine);
    over.renderOrder = 1;
    const patchAt = new THREE.BufferAttribute(new Float32Array(PATCHES * 12), 3), patchUv = new THREE.BufferAttribute(new Float32Array(PATCHES * 8), 2), patchTint = new THREE.BufferAttribute(new Float32Array(PATCHES * 12), 3), patchLit = new THREE.BufferAttribute(new Float32Array(PATCHES * 4), 1), patchSheet = new THREE.BufferAttribute(new Float32Array(PATCHES * 4), 1);
    const laid = new THREE.BufferGeometry();
    laid.setAttribute('position', patchAt); laid.setAttribute('uv', patchUv); laid.setAttribute('tint', patchTint); laid.setAttribute('lit', patchLit); laid.setAttribute('sheet', patchSheet); laid.setIndex(patchIndex);
    laid.setDrawRange(0, 0);
    laid.boundingSphere = new THREE.Sphere(new THREE.Vector3(), SIZE);
    const patch = new THREE.Mesh(laid, patchLook(glow));
    patch.renderOrder = 1; patch.visible = false;
    mesh.add(over, patch);
    scene.add(mesh);
    return { mesh, body, skin, shine: over, cast: PALE, uv, lit, haloUv, haloLit, haloGain, glow, halo, shows: FACES.slice(), art: null, patch, patchAt, patchUv, patchTint, patchLit, patchSheet, dim: false, up: 2, turn: 0 };
  });
  // Lay a table die's marks on its faces: each face's patches, the top face's turned with it to read upright.
  const tint = new THREE.Color(), across = new THREE.Vector3(), spot = new THREE.Vector3();
  let day = false, modelled = false;
  // By day a mark is written in the page's own colours, and as the screen shows them: a role's as the page writes it, a name in the page's text.
  const inkOf = (art: FaceArt): string => (art.colour ? opts.day!.line(art.colour) : opts.day!.ink);
  const lay = (d: Die): void => {
    d.patch.visible = !!d.art; d.shine.visible = !d.art;
    if (!d.art) return;
    const at = d.patchAt.array as Float32Array, uv = d.patchUv.array as Float32Array, tints = d.patchTint.array as Float32Array, lit = d.patchLit.array as Float32Array, sheet = d.patchSheet.array as Float32Array;
    let n = 0;
    for (let f = 0; f < 6; f++) {
      const art = d.art[f];
      if (!art) continue;
      const q = f === d.up ? d.turn & 3 : 0, cos = [1, 0, -1, 0][q]!, sin = [0, 1, 0, -1][q]!, normal = NORMALS[f]!, top = TOPS[f]!;
      across.crossVectors(top, normal);
      if (day) tint.set(inkOf(art)).convertLinearToSRGB(); else tint.set(lightOf(art));
      // The Blender die's clean square is narrower than the block's face.
      for (const p of patchesOf(art, modelled ? 0.7 : undefined)) {
        if (n >= PATCHES) break;
        ([[p.x0, p.y0, p.u0, p.v0], [p.x1, p.y0, p.u1, p.v0], [p.x1, p.y1, p.u1, p.v1], [p.x0, p.y1, p.u0, p.v1]] as const).forEach(([x, y, u, v], k) => {
          const i = n * 4 + k;
          spot.copy(normal).multiplyScalar(HALF + 0.004).addScaledVector(across, (cos * x - sin * y) * SIZE).addScaledVector(top, (sin * x + cos * y) * SIZE);
          at.set([spot.x, spot.y, spot.z], i * 3); uv.set([u, v], i * 2); tints.set([tint.r, tint.g, tint.b], i * 3); lit[i] = f === d.up ? 1 : 0; sheet[i] = p.sheet;
        });
        n++;
      }
    }
    d.patch.geometry.setDrawRange(0, n * 6);
    d.patchAt.needsUpdate = d.patchUv.needsUpdate = d.patchTint.needsUpdate = d.patchLit.needsUpdate = d.patchSheet.needsUpdate = true;
  };
  // Paint a die's faces: each looks at its mark's tile (a table die's are blank), the top one turned to read upright.
  const dress = (d: Die): void => {
    const uv = d.uv.array as Float32Array, lit = d.lit.array as Float32Array;
    for (let n = 0; n < shape.count; n++) {
      const f = shape.face[n]!;
      if (f < 0) { onSheet(EDGE, shape.place[n * 2]!, shape.place[n * 2 + 1]!, uv, n * 2); lit[n] = 0; continue; }
      const [u, v] = turned(shape.place[n * 2]!, shape.place[n * 2 + 1]!, f === d.up ? d.turn : 0);
      onSheet(d.art ? BLANK : TILE[d.shows[f]!], u, v, uv, n * 2); lit[n] = f === d.up ? 1 : 0;
    }
    const haloUv = d.haloUv.array as Float32Array, haloLit = d.haloLit.array as Float32Array, gain = d.haloGain.array as Float32Array;
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const n = f * 4 + k, [u, v] = turned(HALO_PLACE[k]![0], HALO_PLACE[k]![1], f === d.up ? d.turn : 0);
      onSheet(TILE[d.shows[f]!], u, v, haloUv, n * 2); haloLit[n] = f === d.up ? 1 : 0;
      gain.fill(d.shows[f] === 'swords' ? 0.2 : 0.36, n * 3, n * 3 + 3);
    }
    d.uv.needsUpdate = d.lit.needsUpdate = d.haloUv.needsUpdate = d.haloLit.needsUpdate = d.haloGain.needsUpdate = true;
    lay(d);
  };
  const meshes = dice.map((d) => d.mesh);
  const glow = (d: Die, top: number, rest: number): void => { d.glow.top.value = top; d.glow.rest.value = rest; d.halo.top.value = Math.min(2.2, top); d.halo.rest.value = Math.min(2.2, rest); };

  // Sparks at the total, dust kicked up at each knock, and dust hanging in the light.
  const cloud = (count: number, material: THREE.PointsMaterial): { at: Float32Array; go: Float32Array; shape: THREE.BufferGeometry; points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> } => {
    const at = new Float32Array(count * 3).fill(-9), shape2 = new THREE.BufferGeometry();
    shape2.setAttribute('position', new THREE.BufferAttribute(at, 3));
    const points = new THREE.Points(shape2, material);
    points.frustumCulled = false;
    scene.add(points);
    return { at, go: new Float32Array(count * 3), shape: shape2, points };
  };
  const SPARKS = 110, PUFF = 46, DUST = 80;
  const sparks = cloud(SPARKS, new THREE.PointsMaterial({ color: NEON, size: 0.06, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  const puff = cloud(PUFF, new THREE.PointsMaterial({ color: 0xb8b2a2, size: 0.05, transparent: true, opacity: 0, depthWrite: false }));
  const dust = cloud(DUST, new THREE.PointsMaterial({ color: 0xb9c8e6, size: 0.028, transparent: true, opacity: 0.3, depthWrite: false }));
  const drift = Array.from({ length: DUST }, () => [Math.random() * 6.28, 0.2 + Math.random() * 0.5] as const);
  for (let p = 0; p < DUST; p++) dust.at.set([(Math.random() - 0.5) * 6, 0.2 + Math.random() * 4, -3 + Math.random() * 6.5], p * 3);
  let puffAge = 9, puffGain = 0;
  const kick = (at: THREE.Vector3, hard: number): void => {
    puffAge = 0; puffGain = 0.25 + hard * 0.55;
    for (let p = 0; p < PUFF; p++) { const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 1.3) * (0.5 + hard); puff.at.set([at.x + Math.cos(a) * 0.3, 0.03, at.z + Math.sin(a) * 0.3], p * 3); puff.go.set([Math.cos(a) * v, 0.15 + Math.random() * 0.7, Math.sin(a) * v], p * 3); }
  };

  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), cam = new THREE.Vector3(), look = new THREE.Vector3().copy(HELD_LOOK), closeCam = new THREE.Vector3(), closeLook = new THREE.Vector3(), tmp = new THREE.Vector3(), mid = new THREE.Vector3();
  // A narrow, tall screen: stand the camera further back so the table still fits across it.
  const back = (camAt: THREE.Vector3, lookAt: THREE.Vector3, need: number): THREE.Vector3 => tmp.copy(camAt).sub(lookAt).multiplyScalar(Math.max(1, need / camera.aspect)).add(lookAt);
  // Where the camera waits: far enough for the stretch of table it is to show, across the screen and up it.
  const heldCam = (): THREE.Vector3 => {
    const slope = Math.tan((camera.fov * Math.PI) / 360), far = Math.max(HELD_HALF / (slope * camera.aspect), HELD_TALL / slope);
    return tmp.set(HELD_LOOK.x, HELD_LOOK.y + far * Math.sin(HELD_TILT), HELD_LOOK.z + far * Math.cos(HELD_TILT));
  };
  // Everything that glows with the total takes one colour.
  const paint = (colour: number): void => { ring.material.color.set(colour); sparks.points.material.color.set(colour); };

  const dayOrNight = (want: boolean): void => {
    const on = want && !!opts.day;
    if (on === day) return;
    day = on;
    const page = on ? opts.day!.page : BG;
    (scene.background as THREE.Color).set(page); scene.fog!.color.set(page);
    // The dice only: by day the table is not lit, it is the page (table.ts).
    key.intensity = on ? 2.1 : 2.6;
    rim.color.set(on ? 0xdfe6f5 : 0x9db8ff); rim.intensity = on ? 0.5 : 1.5;
    sky.color.set(on ? 0xffffff : 0xb9c8e6); sky.groundColor.set(on ? 0xb4bac6 : 0x0b0f18); sky.intensity = on ? 1.25 : 0.7;
    for (const d of dice) d.skin.color.set(on ? BONE : BODY);
    daylight.value = on ? 1 : 0;
    table.look(on);
    // Light added to a pale page is lost: by day the sparks are ink, the dust kicked up is darker, and none hangs in the air.
    sparks.points.material.blending = on ? THREE.NormalBlending : THREE.AdditiveBlending;
    puff.points.material.color.set(on ? 0x7b818c : 0xb8b2a2);
    dust.points.material.opacity = on ? 0 : 0.3;
  };

  // The Blender die: made the first time it is asked for, then worn by the same three dice in place of the block.
  let modelShape: THREE.BufferGeometry | null = null, modelSkin: THREE.MeshStandardMaterial | null = null;
  const model = (worn: ModelPictures | null): void => {
    modelled = !!worn;
    if (worn) {
      modelShape ??= modelBody();
      modelSkin ??= new THREE.MeshStandardMaterial({ map: worn.colour, normalMap: worn.normal, aoMap: worn.orm, roughnessMap: worn.orm, metalnessMap: worn.orm, roughness: 1, metalness: 1 });
    }
    for (const d of dice) { d.mesh.geometry = worn ? modelShape! : d.body; d.mesh.material = worn ? modelSkin! : d.skin; }
  };

  let last = 0, heldSince = 0, live: Roll | null = null;
  // The next throw to play, picked from the recordings while the dice hang in the hand.
  let ready: Throw | null = null;

  // A table's dice: what each can show. Null: the Lucky Lives marks.
  let carried: FaceArt[][] | null = null;
  const same = (a: FaceArt, b: FaceArt): boolean => JSON.stringify(a) === JSON.stringify(b);
  /** Six faces from what a die can show, in a new order each time. With `up`, that face carries `shown` and the others something else if there is anything else. */
  const sixOf = (can: FaceArt[], up?: number, shown?: FaceArt): FaceArt[] | null => {
    const all = shown ? [shown, ...can] : can;
    if (!all.length) return null;
    const others = (shown ? can.filter((a) => !same(a, shown)) : can.slice()).sort(() => Math.random() - 0.5), from = others.length ? others : all;
    let k = 0;
    return NORMALS.map((_, f) => (shown && f === up ? shown : from[k++ % from.length]!));
  };

  const hold = (now: number, gather = false): void => {
    live = null; heldSince = now;
    dice.forEach((d, i) => { d.shows = FACES.slice(); d.art = carried ? sixOf(carried[i] ?? []) : null; d.dim = false; d.turn = 0; dress(d); d.cast = PALE; });
    // A new showing starts from where the camera waits; it does not fly back from the last result. A table's
    // dice are gathered in sight, and the camera comes back with them.
    if (!gather) { camera.position.copy(heldCam()); look.copy(HELD_LOOK); }
    paint(NEON);
    ring.material.opacity = 0; sparks.points.material.opacity = 0;
    ready ??= recorded();
  };

  // Turn a die's top picture by quarter turns until it is nearest upright for the camera.
  const upright = (d: Die, e: End): void => {
    const d0 = TOPS[e.up]!.clone().applyQuaternion(e.q);
    let best = 9;
    for (let q = 0; q < 4; q++) { const a = (q * Math.PI) / 2, x = d0.x * Math.cos(a) + d0.z * Math.sin(a), z = -d0.x * Math.sin(a) + d0.z * Math.cos(a), p = Math.abs(Math.atan2(-x, -z)); if (p < best) { best = p; d.turn = q; } }
  };

  const roll = (now: number): void => {
    if (live || carried) return;
    const t = ready ?? recorded();
    ready = null;
    const shows = showing(asked);
    dice.forEach((d, i) => {
      const e = t.ends[i]!, mark = shows[i]!;
      // Whatever face the throw left up carries what this die rolled; the rest follow, pair opposite pair.
      d.up = e.up; d.shows = laidOut(e.up, mark);
      upright(d, e);
      dress(d); d.cast = TIER[mark];
    });
    const kind: Kind = shows.every((m) => m === 'skull') ? 'dud' : shows.every((m) => m === 'swords') ? 'lucky' : 'sum';
    const lives = kind === 'dud' ? 7 : kind === 'lucky' ? 14 : shows.reduce((n, m) => n + WORTH[m], 0);
    const order = [0, 1, 2].sort((a, b) => t.ends[a]!.at.x - t.ends[b]!.at.x); // they light left to right
    play(now, t, { shows, kind, lives, order, table: false, paint: PAINT[kind] });
  };

  const rollTable = (shows: FaceArt[], now: number): void => {
    const can = carried;
    if (live || !can) return;
    const t = ready ?? recorded();
    ready = null;
    dice.forEach((d, i) => {
      const e = t.ends[i]!, art = shows[i] ?? can[i]?.[0];
      // Whatever face the throw left up carries what was drawn for this die; its other faces show the rest.
      d.up = e.up; d.art = art ? sixOf(can[i] ?? [], e.up, art) : null; d.dim = !!art && 'word' in art;
      upright(d, e);
      dress(d); d.cast = art ? tint.set(lightOf(art)).getHex() : PALE;
    });
    const front = shows[2] ?? can[2]?.[0];
    // The die in front lights first, then the other two from left to right.
    const order = [2, ...[0, 1].sort((a, b) => t.ends[a]!.at.x - t.ends[b]!.at.x)];
    // What glows with the result is the front die's colour: by day as the page writes it.
    play(now, t, { shows: [], kind: 'sum', lives: 0, order, table: true, paint: day && front ? tint.set(inkOf(front)).getHex() : dice[2]!.cast });
  };

  /** Plays throw `t`, whose dice are dressed for how it ends. */
  const play = (now: number, t: Throw, o: { shows: Mark[]; kind: Kind; lives: number; order: number[]; table: boolean; paint: number }): void => {
    const { shows, kind, lives, order } = o;
    // Frame all three: the camera stands over the middle of them, far enough to hold the widest pair and
    // to keep them all above the words at the foot of the screen.
    mid.set(0, 0, 0); for (const e of t.ends) mid.add(e.at); mid.multiplyScalar(1 / 3);
    const wide = Math.max(...t.ends.map((e) => Math.abs(e.at.x - mid.x))), deep = Math.max(...t.ends.map((e) => Math.abs(e.at.z - mid.z)));
    // No nearer than `near` (owner 2026-12-31: the dice were too big): further off on a phone, where they fill the width.
    const near = 14.5 - 4 * clamp((camera.aspect - 0.7) / 0.6);
    const far = Math.min(21, Math.max(near, (wide + 0.65) / (0.277 * camera.aspect), (deep * 0.84 + 0.6) / 0.15));
    closeCam.set(mid.x, far * 0.84, mid.z + far * 0.54);
    closeLook.set(mid.x, 0.1, mid.z + far * 0.105);
    const simS = t.count / 60, slowFrom = Math.max(0, simS - SLOW), restMs = (slowFrom + (simS - slowFrom) * STRETCH) * 1000;
    const played = (s: number): number => (s < slowFrom ? s : slowFrom + (s - slowFrom) * STRETCH);
    const strikes = order.map((_, n) => restMs + DARK + n * GAP), total = strikes[2]! + SUM;
    paint(NEON);
    ring.material.opacity = 0; sparks.points.material.opacity = 0;
    live = {
      cast: t, shows, kind, lives, table: o.table, paint: o.paint, order, hits: t.hits.map((h) => ({ ...h, at: played(h.at) })), simS, slowFrom, restMs, strikes, total, reach: Math.max(wide, deep), centre: mid.clone(),
      t0: now - (still ? total + 3000 : 0), camFrom: camera.position.clone(), lookFrom: look.clone(), startP: dice.map((d) => d.mesh.position.clone()), startQ: dice.map((d) => d.mesh.quaternion.clone()),
      knocked: 0, dark: false, lit: 0, summed: false, over: false, fired: false,
    };
    if (o.table) events.thrown?.(order);
    events.toss(kind);
  };

  const frame = (now: number): void => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const sec = now / 1000;
    for (let p = 0; p < DUST; p++) { dust.at[p * 3 + 1]! += drift[p]![1] * 0.05 * dt; dust.at[p * 3]! += Math.sin(sec * 0.3 + drift[p]![0]) * 0.03 * dt; if (dust.at[p * 3 + 1]! > 4.4) dust.at[p * 3 + 1] = 0.2; }
    dust.shape.attributes.position!.needsUpdate = true;
    if (puffAge < 0.9) {
      puffAge += dt;
      for (let p = 0; p < PUFF * 3; p += 3) { puff.go[p]! *= 0.94; puff.go[p + 2]! *= 0.94; puff.go[p + 1]! -= 0.5 * dt; puff.at[p]! += puff.go[p]! * dt; puff.at[p + 1] = Math.max(0.02, puff.at[p + 1]! + puff.go[p + 1]! * dt); puff.at[p + 2]! += puff.go[p + 2]! * dt; }
      puff.shape.attributes.position!.needsUpdate = true;
    }
    puff.points.material.opacity = puffAge < 0.9 ? puffGain * (1 - puffAge / 0.9) : 0;
    let shake = 0;
    if (!live) {
      // In the hand: the three hang over the table, each spinning on its own axis, lit.
      const settle = outQuad(clamp((now - heldSince) / 500));
      dice.forEach((d, i) => {
        d.mesh.position.lerp(tmp.set(HELD[i]!.x, HELD[i]!.y + Math.sin(sec * 1.6 + i * 2.1) * 0.07, HELD[i]!.z), 0.02 + settle * 0.14);
        d.mesh.quaternion.slerp(qa.copy(LEAN[i]!).multiply(qb.setFromAxisAngle(AXIS, sec * TURN[i]! * (still ? 0.3 : 1) + i * 2)).multiply(ON_CORNER), 0.05 + settle * 0.1);
        glow(d, 0.95, 0.95);
      });
      camera.position.lerp(heldCam(), 0.07);
      look.lerp(HELD_LOOK, 0.12);
    } else {
      const L = live, t = L.cast, lucky = L.kind === 'lucky', dud = L.kind === 'dud';
      const ms = Math.max(0, now - L.t0), s = ms / 1000;
      const simAt = Math.min(L.simS, s < L.slowFrom ? s : L.slowFrom + (s - L.slowFrom) / STRETCH);
      const f = Math.min(t.count - 1, simAt * 60), i0 = Math.floor(f), i1 = Math.min(t.count - 1, i0 + 1), mix = f - i0, p = t.poses;
      // The throw starts from set places; for a moment the dice ease into it from wherever they hung.
      const ease = clamp(ms / 160);
      mid.set(0, 0, 0);
      dice.forEach((d, i) => {
        const a = (i0 * 3 + i) * 7, b = (i1 * 3 + i) * 7;
        d.mesh.position.set(p[a]! + (p[b]! - p[a]!) * mix, p[a + 1]! + (p[b + 1]! - p[a + 1]!) * mix, p[a + 2]! + (p[b + 2]! - p[a + 2]!) * mix);
        d.mesh.quaternion.copy(qa.set(p[a + 3]!, p[a + 4]!, p[a + 5]!, p[a + 6]!)).slerp(qb.set(p[b + 3]!, p[b + 4]!, p[b + 5]!, p[b + 6]!), mix).normalize();
        if (ease < 1) { d.mesh.position.lerpVectors(L.startP[i]!, d.mesh.position, ease); d.mesh.quaternion.copy(qa.copy(L.startQ[i]!).slerp(d.mesh.quaternion, ease)); }
        mid.add(d.mesh.position);
      });
      mid.multiplyScalar(1 / 3);
      for (; L.knocked < L.hits.length && L.hits[L.knocked]!.at * 1000 <= ms; L.knocked++) { const h = L.hits[L.knocked]!; events.knock(h.hard); if (h.hard > 0.25) kick(dice[h.die]!.mesh.position, h.hard); }
      for (const h of L.hits) { const since = ms - h.at * 1000; if (since >= 0 && since < 220) shake = Math.max(shake, h.hard * 0.06 * (1 - since / 220)); }
      if (!L.dark && ms >= L.restMs) { L.dark = true; events.dark(); }

      // The light. Thrown: every mark goes out at once and the dice roll dark (owner 2026-12-30: "when I
      // start rolling, all of the colors are dead", so the result is the only colour there is). Settled:
      // they light one by one, left to right, and the total lands after the third; the faces that did not
      // come up stay dark, but for a lucky roll. Nothing stutters: a dud only comes up dim.
      const sum = ms - L.total;
      L.order.forEach((i, n) => {
        const d = dice[i]!, x = ms - L.strikes[n]!;
        let top = Math.max(0, 0.95 * (1 - ms / 140)), rest = top;
        if (x >= 0) {
          top = d.dim ? 0.8 + 0.9 * Math.exp(-x / 260) : 1.1 + 1.3 * Math.exp(-x / 260);
          rest = 0;
          if (sum >= 0 && dud) top = 0.42 + 0.7 * Math.exp(-sum / 350);
          if (sum >= 0 && lucky) { top += 1.6 * Math.exp(-sum / 420); rest = 0.9 * clamp(sum / 500); }
          if (n >= L.lit) { // this die's own moment
            L.lit = n + 1;
            events.lit(n, L.table ? [] : L.order.slice(0, n + 1).map((j) => WORTH[L.shows[j]!]));
          }
          if (x < 160) shake = Math.max(shake, 0.025 * (1 - x / 160));
        }
        glow(d, top, rest);
      });

      // The total: everything on the same frame.
      if (sum >= 0 && !L.summed) {
        L.summed = true;
        paint(L.paint);
        const burst = dud ? 0 : lucky ? SPARKS : 54;
        for (let p = 0; p < SPARKS; p++) {
          const ang = Math.random() * Math.PI * 2, v = 1.4 + Math.random() * (lucky ? 4 : 3.2), e = t.ends[p % 3]!.at;
          sparks.at.set([e.x, p < burst ? 0.1 : -9, e.z], p * 3);
          sparks.go.set([Math.cos(ang) * v, 1.5 + Math.random() * 3.6, Math.sin(ang) * v], p * 3);
        }
        L.fired = burst > 0;
        events.total(L.kind, L.lives);
      }
      const wave = clamp(sum / 950);
      if (L.summed && !dud && sum < 200) shake = Math.max(shake, 0.06 * (1 - sum / 200));
      if (L.fired && wave < 1) {
        for (let p = 0; p < SPARKS * 3; p += 3) { sparks.go[p + 1]! -= 9 * dt; sparks.at[p]! += sparks.go[p]! * dt; sparks.at[p + 1]! += sparks.go[p + 1]! * dt; sparks.at[p + 2]! += sparks.go[p + 2]! * dt; }
        sparks.shape.attributes.position!.needsUpdate = true;
      }
      sparks.points.material.opacity = L.fired ? (1 - wave) * 0.9 : 0;
      ring.position.set(L.centre.x, 0.015, L.centre.z);
      ring.scale.setScalar(L.reach + 0.5 + wave * (lucky ? 3.4 : 2.2));
      ring.material.opacity = L.summed && !dud && wave < 1 ? (1 - wave) * 0.6 : 0;
      if (!L.over && ms > L.total + 1100) { L.over = true; events.over(); }

      // The camera pulls back as they are tossed, follows them a little, then closes in while the light is out.
      const away = outQuad(clamp(ms / 500)), lean = inOut(clamp((ms - L.restMs + 150) / 950));
      cam.copy(L.camFrom).lerp(back(HOME, HOME_LOOK, 0.6), away).lerp(closeCam, lean);
      look.copy(L.lookFrom).lerp(tmp.set(mid.x * 0.45, 0, HOME_LOOK.z + (mid.z - 0.4) * 0.3), away);
      look.set(look.x + (closeLook.x - look.x) * lean, look.y + (closeLook.y - look.y) * lean, look.z + (closeLook.z - look.z) * lean);
      camera.position.set(cam.x + Math.sin(ms * 0.085) * shake, cam.y + Math.cos(ms * 0.11) * shake, cam.z);
    }
    // Each die's light on the table under it: as bright as its top mark glows.
    // By day the page takes that colour only from a die that has landed and lit.
    dice.forEach((d, i) => table.pool(i, d.mesh.position, d.cast, d.glow.top.value, live && d.glow.rest.value === 0 ? 1 : 0));
    camera.lookAt(look);
    table.shadows(renderer, meshes);
    renderer.render(scene, camera);
  };

  // The picture's middle can sit to one side of the screen's: the same view, looked at through a window moved over.
  let shiftX = 0;
  const size = { width: opts.width, height: opts.height };
  const resize = (width: number, height: number): void => {
    size.width = width; size.height = height;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    if (shiftX) camera.setViewOffset(width, height, -shiftX, 0, width, height); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };

  dice.forEach((d, i) => d.mesh.position.copy(HELD[i]!));
  resize(opts.width, opts.height);
  hold(0);
  // One kind of thing at a time: everything else is put out of sight for the one drawing.
  const things: THREE.Object3D[] = [floor, ring, sparks.points, puff.points, dust.points, ...dice.flatMap((d) => [d.mesh, d.shine, d.patch])];
  const only = (seen: THREE.Object3D[]) => (): void => {
    for (const t of things) t.visible = seen.includes(t);
    camera.lookAt(look);
    renderer.render(scene, camera);
    for (const t of things) t.visible = true;
  };
  // A table's patches are drawn once too, on dice dressed for the moment; then the dice are as they were.
  const patches = (): void => {
    const was = carried;
    carried = [[{ word: 'A' }], [{ word: 'A' }], [{ icon: 'swords', colour: '#ffffff' }]];
    hold(0);
    only(dice.flatMap((d) => [d.mesh, d.patch]))();
    carried = was;
    hold(0);
  };
  // Where the table can also be the page, that surface is drawn once too.
  const page = (): void => { table.look(true); only([floor])(); table.look(day); };
  const warm = [(): void => table.shadows(renderer, meshes), only([floor]), ...(opts.day ? [page] : []), only(meshes), only(dice.flatMap((d) => [d.mesh, d.shine])), only([ring, sparks.points, puff.points, dust.points]), patches];
  return {
    frame, resize, roll, hold, ask: (lives) => { asked = lives; }, warm, look: dayOrNight, model,
    table: (shown) => { carried = shown; }, rollTable,
    shift: (x) => { if (x !== shiftX) { shiftX = x; resize(size.width, size.height); } },
  };
}
