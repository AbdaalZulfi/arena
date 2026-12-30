import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';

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
 * painted to suit the result; every surface comes from six sheets of pictures, so a die is one draw; the
 * table is a plain lit surface whose shadows come from one small picture of where the dice block the light.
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
}

/** What happens during a roll, as it happens, for the screen around the dice to sound, buzz and write. */
export interface DiceEvents {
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
  /** Back in the hand, waiting for a tap. */
  hold: (now: number) => void;
  /** For a phone that can't keep up: no reflections in the table. */
  lighten: () => void;
  /** What the next roll is to add up to (null: three fair dice). The scene outlives one roll. */
  ask: (lives: number | null) => void;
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
const PAINT: Record<Kind, number> = { sum: NEON, dud: EMBER, lucky: WHITE };

const SIZE = 0.86, HALF = SIZE / 2, BEVEL = 0.03, CUT = 0.12, BODY = 0x2f3644;
// A cube's six faces in three.js order, and for each which way its picture's top points.
const NORMALS = ([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const).map((v) => new THREE.Vector3(...v));
const TOPS = ([[0, 1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, 1, 0]] as const).map((v) => new THREE.Vector3(...v));
const SLOW = 0.42, STRETCH = 3.2, DARK = 560, GAP = 400, SUM = 330; // slow last turn; a dark beat; the dice light one by one; then the total
const HOME = new THREE.Vector3(0, 11, 9.4), HOME_LOOK = new THREE.Vector3(0, 0, 0.9), HELD_CAM = new THREE.Vector3(0, 6, 8.4), HELD_LOOK = new THREE.Vector3(0, 0.9, 0.2);
const HELD = [new THREE.Vector3(-0.78, 1.75, 0.1), new THREE.Vector3(0.78, 1.75, 0.1), new THREE.Vector3(0, 1.55, 1.05)];
// In the hand each die stands on a corner and spins about its own axis, like a top (owner 2026-12-30): each with
// its own lean, its own speed (radians a second) and its own way round.
const ON_CORNER = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 1, 1).normalize(), new THREE.Vector3(0, 1, 0));
const LEAN = [new THREE.Euler(0.34, 0, 0.26), new THREE.Euler(0.3, 0, -0.3), new THREE.Euler(0.44, 0, 0.05)].map((e) => new THREE.Quaternion().setFromEuler(e));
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
const TILE: Record<Mark, number> = { skull: 0, three: 1, four: 2, swords: 3 }, EDGE = 4;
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
  twin: THREE.Mesh;
  /** The halos over the die and over its twin. */
  shine: THREE.Mesh[];
  lamp: THREE.PointLight;
  /** Where each point of the die and of its halos looks on the sheets, and whether it is on the top face. */
  uv: THREE.BufferAttribute; lit: THREE.BufferAttribute; haloUv: THREE.BufferAttribute; haloLit: THREE.BufferAttribute; haloGain: THREE.BufferAttribute;
  glow: Levels;
  halo: Levels;
  shows: Mark[];
  up: number;
  turn: number;
}

interface Roll {
  cast: Throw;
  shows: Mark[];
  kind: Kind;
  lives: number;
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

export function createDice(renderer: THREE.WebGLRenderer, pictures: DicePictures, opts: { width: number; height: number; lives: number | null; still: boolean; events: DiceEvents }): Dice {
  const { events, still } = opts;
  let asked = opts.lives;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 24, 44);
  const camera = new THREE.PerspectiveCamera(32, opts.width / opts.height, 0.1, 80);

  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(-3, 8, 3.5);
  const rim = new THREE.DirectionalLight(0x9db8ff, 1.5);
  rim.position.set(4, 3, -5);
  const sky = new THREE.HemisphereLight(0xb9c8e6, 0x0b0f18, 0.7);
  scene.add(key, rim, sky);

  const shape = dieShape(), halos = haloShape();

  // Where the dice block the key light: each frame they are drawn, plain white, as the light sees them,
  // into a small picture. The table looks itself up in it. One cheap pass in place of a shadow map that
  // every pixel of the table would have to read dozens of times.
  const shade = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, generateMipmaps: false });
  const shadeScene = new THREE.Scene(), shadeCam = new THREE.OrthographicCamera(-5.5, 5.5, 5.5, -5.5, 1, 40);
  shadeCam.position.copy(key.position).normalize().multiplyScalar(16);
  shadeCam.lookAt(0, 0, 0);
  shadeCam.updateMatrixWorld();
  const solid = new THREE.BufferGeometry();
  solid.setAttribute('position', shape.position);
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false });
  const blockers = [0, 1, 2].map(() => { const m = new THREE.Mesh(solid, white); m.frustumCulled = false; shadeScene.add(m); return m; });
  const toShade = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(shadeCam.projectionMatrix).multiply(shadeCam.matrixWorldInverse);

  // The table: dark polished stone under one pool of light. It is the same matt surface three.js always
  // drew, with two changes. Its shadows are read from the small picture above (four looks, a little apart,
  // for a soft edge) and take the key light away where a die blocks it. And it runs on far past the pool
  // and fades into the dark, so no screen, however tall, sees its far edge. It is a little see-through,
  // and the dice hang a second time upside down beneath it, which is all a reflection is.
  const REACH = 120;
  pictures.table.repeat.setScalar(REACH / 22);
  pictures.table.offset.setScalar(0.5 - (0.5 * REACH) / 22);
  const shadeLook = { tShade: { value: shade.texture }, uShade: { value: toShade }, uEdge: { value: new THREE.Color(BG) } };
  const stone = new THREE.MeshStandardMaterial({ map: pictures.table, metalness: 0, roughness: 0.92, transparent: true, opacity: 0.84 });
  stone.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shadeLook);
    shader.vertexShader = 'varying vec3 vAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = 'uniform sampler2D tShade;\nuniform mat4 uShade;\nuniform vec3 uEdge;\nvarying vec3 vAt;\n' + shader.fragmentShader
      // Past the picture of the pool the stone is plain dark.
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec2 past = abs( vMapUv - 0.5 );\ndiffuseColor.rgb = mix( diffuseColor.rgb, uEdge, smoothstep( 0.4, 0.5, max( past.x, past.y ) ) );')
      .replace('#include <lights_fragment_begin>', [
        'vec2 shadeAt = ( uShade * vec4( vAt, 1.0 ) ).xy;',
        'float apart = 0.75 / 512.0;',
        'float dieLit = 1.0 - 0.25 * ( texture2D( tShade, shadeAt + vec2( apart, apart * 0.4 ) ).r + texture2D( tShade, shadeAt + vec2( - apart * 0.4, apart ) ).r + texture2D( tShade, shadeAt + vec2( - apart, - apart * 0.4 ) ).r + texture2D( tShade, shadeAt + vec2( apart * 0.4, - apart ) ).r );',
        // The key light is the first of the two that shine from afar.
        THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tif ( UNROLLED_LOOP_INDEX == 0 ) directLight.color *= dieLit;'),
      ].join('\n'))
      .replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( 14.0, 30.0, length( vAt.xz ) ) );');
  };
  stone.customProgramCacheKey = () => 'table';
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(REACH, REACH), stone);
  floor.rotation.x = -Math.PI / 2;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96), new THREE.MeshBasicMaterial({ color: NEON, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  ring.rotation.x = -Math.PI / 2;
  const under = new THREE.Group();
  under.scale.y = -1;
  scene.add(floor, ring, under);
  ring.renderOrder = 2;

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
    const mesh = new THREE.Mesh(body, skin), twin = new THREE.Mesh(body, skin), lamp = new THREE.PointLight(NEON, 0, 5, 1.6);
    const over = new THREE.Mesh(around, shine), below = new THREE.Mesh(around, shine);
    over.renderOrder = 1; below.renderOrder = -1;
    mesh.add(over); twin.add(below);
    scene.add(mesh, lamp); under.add(twin);
    return { mesh, twin, shine: [over, below], lamp, uv, lit, haloUv, haloLit, haloGain, glow, halo, shows: FACES.slice(), up: 2, turn: 0 };
  });
  // Paint a die's faces: each looks at its mark's tile, the top one turned to read upright.
  const dress = (d: Die): void => {
    const uv = d.uv.array as Float32Array, lit = d.lit.array as Float32Array;
    for (let n = 0; n < shape.count; n++) {
      const f = shape.face[n]!;
      if (f < 0) { onSheet(EDGE, shape.place[n * 2]!, shape.place[n * 2 + 1]!, uv, n * 2); lit[n] = 0; continue; }
      const [u, v] = turned(shape.place[n * 2]!, shape.place[n * 2 + 1]!, f === d.up ? d.turn : 0);
      onSheet(TILE[d.shows[f]!], u, v, uv, n * 2); lit[n] = f === d.up ? 1 : 0;
    }
    const haloUv = d.haloUv.array as Float32Array, haloLit = d.haloLit.array as Float32Array, gain = d.haloGain.array as Float32Array;
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const n = f * 4 + k, [u, v] = turned(HALO_PLACE[k]![0], HALO_PLACE[k]![1], f === d.up ? d.turn : 0);
      onSheet(TILE[d.shows[f]!], u, v, haloUv, n * 2); haloLit[n] = f === d.up ? 1 : 0;
      gain.fill(d.shows[f] === 'swords' ? 0.2 : 0.36, n * 3, n * 3 + 3);
    }
    d.uv.needsUpdate = d.lit.needsUpdate = d.haloUv.needsUpdate = d.haloLit.needsUpdate = d.haloGain.needsUpdate = true;
  };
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
  // Everything that glows with the total takes one colour.
  const paint = (colour: number): void => { ring.material.color.set(colour); sparks.points.material.color.set(colour); };

  let last = 0, heldSince = 0, live: Roll | null = null;
  // The next throw to play, picked from the recordings while the dice hang in the hand.
  let ready: Throw | null = null;

  const hold = (now: number): void => {
    live = null; heldSince = now;
    for (const d of dice) { d.shows = FACES.slice(); d.turn = 0; dress(d); d.lamp.color.set(NEON); }
    paint(NEON);
    ring.material.opacity = 0; sparks.points.material.opacity = 0;
    ready ??= recorded();
  };

  const roll = (now: number): void => {
    if (live) return;
    const t = ready ?? recorded();
    ready = null;
    const shows = showing(asked);
    dice.forEach((d, i) => {
      const e = t.ends[i]!, mark = shows[i]!;
      // Whatever face the throw left up carries what this die rolled; the rest follow, pair opposite pair.
      d.up = e.up; d.shows = laidOut(e.up, mark);
      // Turn the top face's picture by quarter turns until it is nearest upright for the camera.
      const d0 = TOPS[e.up]!.clone().applyQuaternion(e.q);
      let best = 9;
      for (let q = 0; q < 4; q++) { const a = (q * Math.PI) / 2, x = d0.x * Math.cos(a) + d0.z * Math.sin(a), z = -d0.x * Math.sin(a) + d0.z * Math.cos(a), p = Math.abs(Math.atan2(-x, -z)); if (p < best) { best = p; d.turn = q; } }
      dress(d); d.lamp.color.set(NEON);
    });
    const kind: Kind = shows.every((m) => m === 'skull') ? 'dud' : shows.every((m) => m === 'swords') ? 'lucky' : 'sum';
    const lives = kind === 'dud' ? 7 : kind === 'lucky' ? 14 : shows.reduce((n, m) => n + WORTH[m], 0);
    // Frame all three: the camera stands over the middle of them, far enough to hold the widest pair and
    // to keep them all above the words at the foot of the screen.
    mid.set(0, 0, 0); for (const e of t.ends) mid.add(e.at); mid.multiplyScalar(1 / 3);
    const wide = Math.max(...t.ends.map((e) => Math.abs(e.at.x - mid.x))), deep = Math.max(...t.ends.map((e) => Math.abs(e.at.z - mid.z)));
    const far = Math.min(19, Math.max(8.6, (wide + 0.65) / (0.277 * camera.aspect), (deep * 0.84 + 0.6) / 0.15));
    closeCam.set(mid.x, far * 0.84, mid.z + far * 0.54);
    closeLook.set(mid.x, 0.1, mid.z + far * 0.06);
    const order = [0, 1, 2].sort((a, b) => t.ends[a]!.at.x - t.ends[b]!.at.x); // they light left to right
    const simS = t.count / 60, slowFrom = Math.max(0, simS - SLOW), restMs = (slowFrom + (simS - slowFrom) * STRETCH) * 1000;
    const played = (s: number): number => (s < slowFrom ? s : slowFrom + (s - slowFrom) * STRETCH);
    const strikes = order.map((_, n) => restMs + DARK + n * GAP), total = strikes[2]! + SUM;
    paint(NEON);
    ring.material.opacity = 0; sparks.points.material.opacity = 0;
    live = {
      cast: t, shows, kind, lives, order, hits: t.hits.map((h) => ({ ...h, at: played(h.at) })), simS, slowFrom, restMs, strikes, total, reach: Math.max(wide, deep), centre: mid.clone(),
      t0: now - (still ? total + 3000 : 0), camFrom: camera.position.clone(), lookFrom: look.clone(), startP: dice.map((d) => d.mesh.position.clone()), startQ: dice.map((d) => d.mesh.quaternion.clone()),
      knocked: 0, dark: false, lit: 0, summed: false, over: false, fired: false,
    };
    events.toss(kind);
  };

  const blocked = (): void => {
    renderer.setRenderTarget(shade); renderer.setClearColor(0x000000, 1);
    renderer.render(shadeScene, shadeCam);
    renderer.setRenderTarget(null);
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
        glow(d, 0.95, 0.95); d.lamp.intensity = 2.2;
      });
      camera.position.lerp(back(HELD_CAM, HELD_LOOK, 0.72), 0.07);
      look.copy(HELD_LOOK);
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
      const knock = [0, 0, 0];
      for (const h of L.hits) { const since = ms - h.at * 1000; if (since >= 0 && since < 220) shake = Math.max(shake, h.hard * 0.06 * (1 - since / 220)); if (since >= 0 && since < 280) knock[h.die] = Math.max(knock[h.die]!, (0.35 + h.hard) * (1 - since / 280)); }
      if (!L.dark && ms >= L.restMs) { L.dark = true; events.dark(); }

      // The light. Rolling: low and steady, each die flaring as it is knocked. Settled: all of it cuts out.
      // Then the dice light one by one, left to right, and the total lands after the third. Nothing
      // stutters: a dud only comes up dim.
      const sum = ms - L.total;
      L.order.forEach((i, n) => {
        const d = dice[i]!, x = ms - L.strikes[n]!;
        let top = 0.5 + knock[i]! * 0.9, rest = top;
        if (ms >= L.restMs && x < 0) top = rest = Math.max(0, 0.5 * (1 - (ms - L.restMs) / 90));
        else if (x >= 0) {
          top = 1.1 + 1.3 * Math.exp(-x / 260);
          rest = 0.1 * clamp((sum - 200) / 500);
          if (sum >= 0 && dud) top = 0.42 + 0.7 * Math.exp(-sum / 350);
          if (sum >= 0 && lucky) { top += 1.6 * Math.exp(-sum / 420); rest = 0.9 * clamp(sum / 500); }
          if (n >= L.lit) { // this die's own moment
            L.lit = n + 1; d.lamp.color.set(TIER[L.shows[i]!]);
            events.lit(n, L.order.slice(0, n + 1).map((j) => WORTH[L.shows[j]!]));
          }
          if (x < 160) shake = Math.max(shake, 0.025 * (1 - x / 160));
        }
        glow(d, top, rest);
        d.lamp.intensity = top * (x >= 0 ? 3.4 : 2.4);
      });

      // The total: everything on the same frame.
      if (sum >= 0 && !L.summed) {
        L.summed = true;
        paint(PAINT[L.kind]);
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
    dice.forEach((d, i) => {
      d.lamp.position.set(d.mesh.position.x, d.mesh.position.y + 0.2, d.mesh.position.z); d.twin.position.copy(d.mesh.position); d.twin.quaternion.copy(d.mesh.quaternion);
      blockers[i]!.position.copy(d.mesh.position); blockers[i]!.quaternion.copy(d.mesh.quaternion);
    });
    camera.lookAt(look);
    blocked();
    renderer.render(scene, camera);
  };

  const resize = (width: number, height: number): void => {
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  dice.forEach((d, i) => d.mesh.position.copy(HELD[i]!));
  resize(opts.width, opts.height);
  camera.position.copy(back(HELD_CAM, HELD_LOOK, 0.72));
  hold(0);
  const lighten = (): void => { under.visible = false; stone.opacity = 1; };
  // One kind of thing at a time: everything else is put out of sight for the one drawing.
  const things: THREE.Object3D[] = [floor, ring, sparks.points, puff.points, dust.points, ...dice.flatMap((d) => [d.mesh, d.twin, ...d.shine])];
  const only = (seen: THREE.Object3D[]) => (): void => {
    for (const t of things) t.visible = seen.includes(t);
    camera.lookAt(look);
    renderer.render(scene, camera);
    for (const t of things) t.visible = true;
  };
  const warm = [blocked, only([floor]), only(dice.flatMap((d) => [d.mesh, d.twin])), only(dice.flatMap((d) => [d.mesh, d.twin, ...d.shine])), only([ring, sparks.points, puff.points, dust.points])];
  return { frame, resize, roll, hold, lighten, ask: (lives) => { asked = lives; }, warm };
}
