import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';

/**
 * The Lucky Lives dice (PLAN.md 3.9): three dice thrown with real physics, which light up one by one and
 * add up to your lives. This file is the scene and nothing else: three.js draws it and cannon-es throws
 * it, on whatever graphics context it is handed (expo-gl in the Android app, a canvas on the web). The
 * screen around it (the words, the button, sound and haptics) is DiceStage, which listens to `events`.
 *
 * The dice are fair: each has two skulls and a 3 (all worth 3), a 4 and two faces of swords (all worth 4).
 * Added up that is 9 to 12; three skulls is the dud (7) and three swords the lucky roll (14). The server
 * has already rolled (Bracket.livesOf); here the dice are told to show a throw that adds up to its number.
 */

export type Mark = 'skull' | 'three' | 'four' | 'swords';
export type Surface = 'glow' | 'halo' | 'face' | 'depth' | 'rough';
export type Kind = 'sum' | 'dud' | 'lucky';

/** The baked pictures (tools/dice), on the graphics chip. `fork` gives another handle on the same picture, so each face can turn its own. */
export interface DicePictures {
  marks: Record<Mark, Record<Surface, THREE.Texture>>;
  edge: THREE.Texture;
  table: THREE.Texture;
  fork: (picture: THREE.Texture) => THREE.Texture;
}

/** What happens during a roll, as it happens, for the screen around the dice to sound, buzz and write. */
export interface DiceEvents {
  toss: () => void;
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
  /** For a phone that can't keep up: no shadows and no reflections in the table. */
  lighten: () => void;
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

type Pose = [number, number, number, number, number, number, number];
interface Hit { at: number; hard: number; die: number }
interface End { q: THREE.Quaternion; up: number; at: THREE.Vector3 }
interface Throw { frames: Pose[][]; hits: Hit[]; ends: End[]; from: THREE.Quaternion[] }

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const flip = (): number => (Math.random() < 0.5 ? -1 : 1);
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

/** The shape: one solid block, flat faces, a crisp bevel on every edge and the eight corners cut off. */
function dieShape(): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [], e = [HALF, HALF - BEVEL, HALF - CUT];
  for (const [a, b, c] of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) pts.push(new THREE.Vector3(sx * e[a]!, sy * e[b]!, sz * e[c]!));
  const hull = new ConvexGeometry(pts), pos = hull.getAttribute('position'), nor = hull.getAttribute('normal');
  // Sort its triangles: the six flat faces each take their own mark (lots 0 to 5); the bevels (6) and the
  // cut corners (7) get the lay of their own flat, shifted so no two wear alike.
  const lots = Array.from({ length: 8 }, () => ({ p: [] as number[], n: [] as number[], uv: [] as number[] }));
  const v = new THREE.Vector3(), n = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), frac = (x: number): number => x - Math.floor(x);
  for (let tri = 0; tri < pos.count; tri += 3) {
    n.fromBufferAttribute(nor, tri);
    const f = NORMALS.findIndex((axis) => axis.dot(n) > 0.999), slanted = [n.x, n.y, n.z].filter((c) => Math.abs(c) > 0.1).length;
    const lot = lots[f >= 0 ? f : slanted === 2 ? 6 : 7]!;
    if (f >= 0) { u.crossVectors(TOPS[f]!, NORMALS[f]!); w.copy(TOPS[f]!); } else { u.crossVectors(Math.abs(n.y) < 0.9 ? TOPS[0]! : NORMALS[0]!, n).normalize(); w.crossVectors(n, u); }
    const du = f >= 0 ? 0.5 : frac(Math.sin(n.x * 12.9 + n.y * 78.2 + n.z * 37.7) * 43758.5), dv = f >= 0 ? 0.5 : frac(Math.sin(n.x * 93.9 + n.y * 67.3 + n.z * 11.1) * 24634.6);
    for (let k = 0; k < 3; k++) {
      v.fromBufferAttribute(pos, tri + k);
      lot.p.push(v.x, v.y, v.z); lot.n.push(n.x, n.y, n.z);
      lot.uv.push(v.dot(u) / SIZE + du, v.dot(w) / SIZE + dv);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(lots.flatMap((l) => l.p), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(lots.flatMap((l) => l.n), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(lots.flatMap((l) => l.uv), 2));
  let from = 0;
  lots.forEach((l, i) => { g.addGroup(from, l.p.length / 3, i); from += l.p.length / 3; });
  hull.dispose();
  return g;
}

/**
 * One throw, worked out ahead of the picture: three rigid dice, gravity, a table and unseen walls. It
 * yields as it goes, so a phone can work it out a little each frame while the dice hang in the hand.
 * Returns nothing when the throw is no good (a die leaning on another, or off the table).
 */
function* cast(): Generator<void, Throw | null, void> {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -30, 0) });
  world.allowSleep = true;
  world.defaultContactMaterial.restitution = 0.42;
  world.defaultContactMaterial.friction = 0.3;
  const wall = (x: number, z: number, rx: number, ry: number): void => { const b = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() }); b.position.set(x, 0, z); b.quaternion.setFromEuler(rx, ry, 0); world.addBody(b); };
  wall(0, 0, -Math.PI / 2, 0); wall(-2.4, 0, 0, Math.PI / 2); wall(2.4, 0, 0, -Math.PI / 2); wall(0, -3.2, 0, 0); wall(0, 3.4, 0, Math.PI);
  const from: THREE.Quaternion[] = [];
  const bodies = HELD.map((at) => {
    // Tossed up from the hand toward the middle of the table, so they meet there.
    const b = new CANNON.Body({ mass: 1, shape: new CANNON.Box(new CANNON.Vec3(HALF, HALF, HALF)), sleepSpeedLimit: 0.12, sleepTimeLimit: 0.2, angularDamping: 0.12 });
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28)));
    from.push(q);
    b.position.set(at.x, at.y, at.z);
    b.velocity.set((rnd(-0.7, 0.7) - at.x) / 0.9 + rnd(-1, 1), rnd(7.5, 9.5), (rnd(-1.3, 0.2) - at.z) / 0.9 + rnd(-1, 1));
    b.angularVelocity.set(rnd(9, 16) * flip(), rnd(6, 12) * flip(), rnd(9, 16) * flip());
    b.quaternion.set(q.x, q.y, q.z, q.w);
    world.addBody(b);
    return b;
  });
  const frames: Pose[][] = [], hits: Hit[] = [], lastHit = [-1, -1, -1], was = new CANNON.Vec3();
  let asleep = false;
  for (let n = 0; n < 60 * 7 && !asleep; n++) {
    const before = bodies.map((b) => b.velocity.clone());
    world.step(1 / 120); world.step(1 / 120);
    bodies.forEach((b, i) => {
      // Any sudden change of speed is a knock, on the table or on another die.
      b.velocity.vsub(before[i]!, was); was.y += 0.5;
      const jolt = was.length();
      if (jolt > 2.2 && n / 60 - lastHit[i]! > 0.07) { lastHit[i] = n / 60; hits.push({ at: n / 60, hard: Math.min(1, jolt / 13), die: i }); }
    });
    frames.push(bodies.map((b): Pose => [b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]));
    asleep = bodies.every((b) => b.sleepState === CANNON.Body.SLEEPING);
    if (n % 12 === 11) yield;
  }
  if (!asleep) return null;
  const last = frames[frames.length - 1]!;
  const ends = last.map((f): End & { flat: boolean } => {
    const q = new THREE.Quaternion(f[3], f[4], f[5], f[6]), ups = NORMALS.map((axis) => axis.clone().applyQuaternion(q).y), up = ups.indexOf(Math.max(...ups));
    return { q, up, flat: ups[up]! > 0.999 && f[1] < HALF + 0.02, at: new THREE.Vector3(f[0], f[1], f[2]) };
  });
  // Each must lie flat on the table, in view, not leaning on or sitting on another.
  if (ends.some((e) => !e.flat || Math.abs(e.at.x) > 1.5 || e.at.z > 1.3 || e.at.z < -2.5)) return null;
  // Drop the moments they all lay still before the table called them settled.
  const same = (a: Pose, b: Pose): boolean => Math.abs(a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6]) > 0.99995 && Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2]) < 0.004;
  let end = frames.length - 1;
  while (end > 0 && frames[end - 1]!.every((f, i) => same(f, last[i]!))) end--;
  frames.length = Math.min(frames.length, end + 3);
  if (frames.length < 80 || frames.length > 260) return null;
  return { frames, hits, ends, from };
}

interface Die {
  mesh: THREE.Mesh;
  twin: THREE.Mesh;
  lamp: THREE.PointLight;
  faces: THREE.MeshStandardMaterial[];
  halos: THREE.MeshBasicMaterial[];
  /** Each face's own handles on each mark's pictures, made when first shown. */
  worn: Partial<Record<Mark, Record<Surface, THREE.Texture>>>[];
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
  const { events, lives: asked, still } = opts;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 24, 44);
  const camera = new THREE.PerspectiveCamera(32, opts.width / opts.height, 0.1, 60);

  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(-3, 8, 3.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 26 });
  key.shadow.radius = 4; key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
  const rim = new THREE.DirectionalLight(0x9db8ff, 1.5);
  rim.position.set(4, 3, -5);
  // The sky and the table's own light, in place of a room to reflect.
  scene.add(key, rim, new THREE.HemisphereLight(0xb9c8e6, 0x0b0f18, 0.7));

  // The table: dark polished stone under one pool of light. It is a little see-through, and the dice hang
  // a second time upside down beneath it, which is all a reflection is.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.MeshStandardMaterial({ map: pictures.table, metalness: 0, roughness: 0.92, transparent: true, opacity: 0.84 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96), new THREE.MeshBasicMaterial({ color: NEON, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  ring.rotation.x = -Math.PI / 2;
  const under = new THREE.Group();
  under.scale.y = -1;
  scene.add(floor, ring, under);

  const shape = dieShape(), haloShape = new THREE.PlaneGeometry(SIZE * 1.9, SIZE * 1.9);
  // The bevels and the cut corners take the knocks, the corners most of all.
  const bevels = new THREE.MeshStandardMaterial({ color: BODY, map: pictures.edge, roughness: 0.8, metalness: 0.08 });
  const corners = new THREE.MeshStandardMaterial({ color: 0x3d4553, map: pictures.edge, roughness: 0.8, metalness: 0.08 });
  const dice: Die[] = [0, 1, 2].map(() => {
    const faces = FACES.map(() => new THREE.MeshStandardMaterial({ color: BODY, roughness: 1, metalness: 0.08, emissive: 0xffffff, emissiveIntensity: 0.95, bumpScale: 5 }));
    const halos = FACES.map(() => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const mesh = new THREE.Mesh(shape, [...faces, bevels, corners]), twin = new THREE.Mesh(shape, mesh.material), lamp = new THREE.PointLight(NEON, 0, 5, 1.6);
    mesh.castShadow = mesh.receiveShadow = true;
    NORMALS.forEach((n, i) => {
      // The light each mark throws around itself: a soft sheet lying just over its face, wider than the die.
      const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(TOPS[i]!, n), TOPS[i]!, n));
      for (const body of [mesh, twin]) { const halo = new THREE.Mesh(haloShape, halos[i]!); halo.quaternion.copy(turn); halo.position.copy(n).multiplyScalar(HALF + 0.012); body.add(halo); }
    });
    scene.add(mesh, lamp); under.add(twin);
    return { mesh, twin, lamp, faces, halos, worn: FACES.map(() => ({})), shows: FACES.slice(), up: 2, turn: 0 };
  });
  // A face takes its own handles on a mark's pictures, so two dice showing a 3 can each turn it their own way.
  const dress = (d: Die): void => d.shows.forEach((mark, i) => {
    const worn = d.worn[i]!;
    let mine = worn[mark];
    if (!mine) {
      const source = pictures.marks[mark];
      mine = { glow: pictures.fork(source.glow), halo: pictures.fork(source.halo), face: pictures.fork(source.face), depth: pictures.fork(source.depth), rough: pictures.fork(source.rough) };
      for (const t of Object.values(mine)) t.center.set(0.5, 0.5);
      worn[mark] = mine;
    }
    for (const t of Object.values(mine)) t.rotation = ((i === d.up ? d.turn : 0) * Math.PI) / 2;
    const face = d.faces[i]!, halo = d.halos[i]!;
    if (face.emissiveMap !== mine.glow) { face.emissiveMap = mine.glow; face.map = mine.face; face.bumpMap = mine.depth; face.roughnessMap = mine.rough; face.needsUpdate = true; halo.map = mine.halo; halo.needsUpdate = true; }
  });
  const glow = (d: Die, top: number, rest: number): void => d.faces.forEach((m, i) => { const level = i === d.up ? top : rest; m.emissiveIntensity = level; d.halos[i]!.color.setScalar(Math.min(2.2, level) * (d.shows[i] === 'swords' ? 0.2 : 0.36)); });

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
  // The next throw, worked out a little each frame while the dice hang in the hand.
  let ready: Throw | null = null, working: Generator<void, Throw | null, void> | null = null;
  const think = (budgetMs: number): void => {
    const began = Date.now();
    while (!ready && Date.now() - began < budgetMs) {
      working ??= cast();
      const step = working.next();
      if (step.done) { working = null; ready = step.value; }
    }
  };

  const hold = (now: number): void => {
    live = null; heldSince = now;
    for (const d of dice) { d.shows = FACES.slice(); d.turn = 0; dress(d); d.lamp.color.set(NEON); }
    paint(NEON);
    ring.material.opacity = 0; sparks.points.material.opacity = 0;
  };

  const roll = (now: number): void => {
    if (live) return;
    think(60000); // whatever is left of the working-out, at once
    const t = ready;
    if (!t) return;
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
    const simS = t.frames.length / 60, slowFrom = Math.max(0, simS - SLOW), restMs = (slowFrom + (simS - slowFrom) * STRETCH) * 1000;
    const played = (s: number): number => (s < slowFrom ? s : slowFrom + (s - slowFrom) * STRETCH);
    const strikes = order.map((_, n) => restMs + DARK + n * GAP), total = strikes[2]! + SUM;
    paint(NEON);
    ring.material.opacity = 0; sparks.points.material.opacity = 0;
    live = {
      cast: t, shows, kind, lives, order, hits: t.hits.map((h) => ({ ...h, at: played(h.at) })), simS, slowFrom, restMs, strikes, total, reach: Math.max(wide, deep), centre: mid.clone(),
      t0: now - (still ? total + 3000 : 0), camFrom: camera.position.clone(), lookFrom: look.clone(), startP: dice.map((d) => d.mesh.position.clone()), startQ: dice.map((d) => d.mesh.quaternion.clone()),
      knocked: 0, dark: false, lit: 0, summed: false, over: false, fired: false,
    };
    events.toss();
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
      // In the hand: the three hang over the table, each spinning on its own axis, lit. Meanwhile the next throw is worked out.
      think(5);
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
      const f = Math.min(t.frames.length - 1, simAt * 60), i0 = Math.floor(f), i1 = Math.min(t.frames.length - 1, i0 + 1), mix = f - i0;
      // The throw starts from set places; for a moment the dice ease into it from wherever they hung.
      const ease = clamp(ms / 160);
      mid.set(0, 0, 0);
      dice.forEach((d, i) => {
        const a = t.frames[i0]![i]!, b = t.frames[i1]![i]!;
        d.mesh.position.set(a[0] + (b[0] - a[0]) * mix, a[1] + (b[1] - a[1]) * mix, a[2] + (b[2] - a[2]) * mix);
        d.mesh.quaternion.copy(qa.set(a[3], a[4], a[5], a[6])).slerp(qb.set(b[3], b[4], b[5], b[6]), mix);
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
    for (const d of dice) { d.lamp.position.set(d.mesh.position.x, d.mesh.position.y + 0.2, d.mesh.position.z); d.twin.position.copy(d.mesh.position); d.twin.quaternion.copy(d.mesh.quaternion); }
    camera.lookAt(look);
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
  const lighten = (): void => {
    renderer.shadowMap.enabled = false;
    key.castShadow = false;
    under.visible = false;
    floor.material.opacity = 1;
    scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const one of Array.isArray(m) ? m : m ? [m] : []) one.needsUpdate = true; });
  };
  return { frame, resize, roll, hold, lighten };
}
