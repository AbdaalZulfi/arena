import * as THREE from 'three';

import { bytesOf } from '@/src/core/dice/bytes';
import { dieWith, markOf, SIDES, type FaceArt, type Side } from '@/src/core/dice/faces';
import { kindOf, LIVES_WORTH, livesOf, marksFor, type LivesKind, type LivesMark } from '@/src/core/dice/lives';
import type { Note } from '@/src/core/dice/trayTrack';
import { LUCKY_DIE, TRAY, type PackedShape } from '@/src/core/dice/trayModel';
import { TRAY_THROWS } from '@/src/core/dice/trayThrows';

/**
 * The app's dice, modelled in Blender, and their tray (owner 2026-12-31 and 2027-01-01, every part of it
 * chosen on a preview page; PLAN.md 3.9). Three matte dice with their marks cut into them hang in the air in
 * an uneven triangle, each turning on a corner, and you look at them face to face. Tap and they drop: the
 * camera tips down after them, the round tray comes into view with Arena's mark carved in its floor, and they
 * knock about in it and come to rest. Then the camera comes in, and from left to right the top mark of each
 * die fills with colour as enamel does, not as a light, while the lives are added up: blue whatever it shows
 * (owner 2027-01-01: "one consistent color"). Only three of a kind changes it, all three at once: three skulls
 * to red, three swords to gold.
 *
 * The Play tab throws the same dice into the same tray (owner 2027-01-01: "we want the same concept"): one
 * carries tonight's roles, the other two the first two letters of tonight's players' names (faces.ts). There the
 * role is counted first, then the two names from left to right, all in the role's own colour, and Arena's mark
 * fills with it at the end. Nobody has a colour of their own.
 *
 * There is a near-black die for the dark theme and an ivory one for the light. Nothing here has a picture:
 * the shapes come from trayModel.ts and everything is plain paint, so there is nothing to load.
 *
 * The throws are real but recorded (trayThrows.ts, by tools/dice/tray.mjs). The marks are
 * part of the die's shape, so what a die shows is settled by how it is turned in its recording: a cube turned
 * by quarter turns falls just the same.
 */

/** The dice's enamel, the tray and the air, for the dark theme and the light. The same as on the preview page. */
const LOOKS = {
  dark: {
    stage: '#111827', floor: '#1F2937', line: '#4B5563', rim: '#2A3443', carve: '#18202D', spark: '#303C50', glow: '#202C47', ground: '#0A0F19', pool: '#151D2E', shade: '#04060B', ripple: '#7C8AA3',
    count: '#5AA2FF', dud: '#F0503F', lucky: '#FBBF24', luckyWords: '#FBBF24', amber: '#FBBF24',
    body: [0.022, 0.022, 0.026], bodyRough: 0.6, mark: [0.84, 0.78, 0.64], markRough: 0.7,
  },
  light: {
    stage: '#F3F4F6', floor: '#DFE3E9', line: '#AEB5C2', rim: '#FFFFFF', carve: '#A9B1BE', spark: '#FFFFFF', glow: '#FFFFFF', ground: '#DCE0E7', pool: '#ECEEF2', shade: '#AEB6C3', ripple: '#8E98A8',
    count: '#1D5FD0', dud: '#C21F32', lucky: '#E88300', luckyWords: '#B45309', amber: '#E88300',
    body: [0.86, 0.8, 0.68], bodyRough: 0.62, mark: [0.05, 0.05, 0.056], markRough: 0.85,
  },
} as const;
type Kind = LivesKind;
/** The colour of the numbers written under the dice: the count's own, or what three of a kind turns it to. */
export const countColour = (kind: Kind, night: boolean): string => LOOKS[night ? 'dark' : 'light'][kind === 'sum' ? 'count' : kind === 'lucky' ? 'luckyWords' : kind];

/** What happens during a roll, as it happens, for the screen around the dice to buzz and write. */
export interface DiceEvents {
  /** They are let go: the dice in the order they will be counted (a page's dice by their place on its table). */
  toss: (order: number[]) => void;
  /** A die knocked the tray or another die; 0 to 1. */
  knock: (strength: number) => void;
  /** One more die is counted; what each counted die is worth so far. */
  lit: (worths: number[]) => void;
  total: (kind: Kind, lives: number) => void;
  /** The roll is over: time for the buttons. */
  over: () => void;
}
/** A page's table: what each of its three dice can show. The last is counted first and hangs at the top. */
export type TableFaces = readonly [FaceArt[], FaceArt[], FaceArt[]];

export interface TrayDice {
  /** Draw one frame; `now` in milliseconds. */
  frame: (now: number) => void;
  /** The picture's size, how much of its top and foot the words take, and how far right of its middle the dice go (in its own pixels). */
  resize: (width: number, height: number, top: number, foot: number, shift?: number) => void;
  /** Let them go. Nothing happens while a roll is running. */
  roll: (now: number) => void;
  /** Hanging in the air. `gather`: lifted from where they lie. */
  hold: (now: number, gather?: boolean) => void;
  /** The Lucky Lives dice, and what their next roll is to add up to (null: three fair dice), or three of one mark (a try-out). Follow it with `hold`. */
  ask: (lives: number | null, mark?: LivesMark | null) => void;
  /** The hanging dice are told, as they are thrown, what to add up to. Follow it with `roll`. */
  landOn: (lives: number) => void;
  /** The dice of a page's table. Follow it with `hold`. */
  table: (faces: TableFaces) => void;
  /** Let a table's dice go, to end on these three, filling with this colour. */
  rollTable: (shows: readonly [FaceArt, FaceArt, FaceArt], colour: string, now: number) => void;
  /**
   * Getting ready, a piece at a time: each step draws one kind of thing for the first time, which is when the
   * graphics chip builds what it needs to draw it. Run one a frame, ahead of showing the dice, and the wait is
   * spread thin and over before anyone looks.
   */
  warm: (() => void)[];
}
/** What the roll is heard through (trayTrack.ts). */
export interface TrayTrack { ready: (notes: Note[]) => void; play: () => void; late: () => number | null }

const DIE = 0.75, HANG = 18, TRAY_EDGE = 8.2, REACH = 4.2, UP = new THREE.Vector3(0, 1, 0);
// Where each die hangs from the middle of the three: across, up and towards you. tools/dice/tray.mjs starts from the same.
const SPOTS = [[0.15, 1.55, -0.4], [-1.6, -0.75, 0.4], [1.5, -1, 0]] as const;
// The count is four even beats: a die, a die, a die, the total (owner 2027-01-01, of uneven ones: "the pacing was a
// bit incorrect"). In ms: how long before the dice lie still the camera starts in, so that it has arrived when the
// count begins; lying still to the first beat; a beat; and the total to the buttons.
const AHEAD = 350, FIRST = 350, BEAT = 460, TOTAL = FIRST + 3 * BEAT, OVER = 850;
// The sound starts a little late on a phone, and by how much differs. The scene finds out while the dice are in the
// air and falls in with it: how late it will wait for, and how much slower time runs meanwhile.
const HEARD = 9; // how many knocks of a throw are heard
const LATEST = 220, SLOWER = 0.28, LISTEN = [110, 200, 320, 480];
/** How long the dice take back up, in ms. */
export const TRAY_LIFT = 900;
// How much finer than the screen the dice are drawn on a phone: between these, no more pixels than that in all, and
// no more than so many ms of each frame spent filling them.
const COARSEST = 0.67, FINEST = 2, MOST = 6e6, FILL_MS = 7;
// A table's own colour is mixed less deep than the count's, so that it is still the colour of its name.
const ROLE_DEEP = 0.86;
// How a counted mark fills: poured in, with hardly a flash (owner 2027-01-01, of a quick bright one: "the zap effect ... is a bit weird").
const PULSE = 0.1, POUR = 9, FILL = 0.9;
// How fast the count's colour turns when it was three of a kind.
const TURN = 7;
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((v) => new THREE.Vector3(v[0], v[1], v[2]));
// Which mark is on which side of the Lucky Lives die, and which way its top points.
const LIVES_SIDES: MarkedSide[] = [
  { mark: 'skull', out: AXES[2]!, top: AXES[5]! }, { mark: 'skull', out: AXES[3]!, top: AXES[4]! },
  { mark: 'zero', out: AXES[4]!, top: AXES[2]! }, { mark: 'zero', out: AXES[5]!, top: AXES[2]! },
  { mark: 'swords', out: AXES[0]!, top: AXES[2]! }, { mark: 'swords', out: AXES[1]!, top: AXES[2]! },
];
// Where a table's dice hang: the last of them (Play's role die) at the top of the triangle.
const PLACE = [2, 0, 1];

const clamp = (t: number): number => Math.max(0, Math.min(1, t));
const smooth = (t: number): number => t * t * (3 - 2 * t);
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

function shapeOf(packed: PackedShape, size: number): { position: THREE.BufferAttribute; normal: THREE.BufferAttribute; shade: Uint8Array; index: THREE.BufferAttribute } {
  const position = new Float32Array(packed.points * 3), normal = new Float32Array(packed.points * 3);
  new Int16Array(bytesOf(packed.position).buffer).forEach((v, i) => { position[i] = (v / 32767) * packed.reach * size; });
  new Int8Array(bytesOf(packed.normal).buffer).forEach((v, i) => { normal[i] = v / 127; });
  return { position: new THREE.BufferAttribute(position, 3), normal: new THREE.BufferAttribute(normal, 3), shade: bytesOf(packed.shade), index: new THREE.BufferAttribute(new Uint16Array(bytesOf(packed.index).buffer), 1) };
}

interface MarkedSide extends Side { mark: string }
interface Hit { at: number; hard: number; die: number; floor: boolean }
interface Throw { count: number; poses: Float32Array; hits: Hit[] }
let lastThrow = -1;
/** One of the recorded throws, not the one before; half the time in a mirror, left for right. */
function recorded(): Throw {
  let n = Math.floor(Math.random() * TRAY_THROWS.length);
  if (n === lastThrow) n = (n + 1) % TRAY_THROWS.length;
  lastThrow = n;
  const bytes = bytesOf(TRAY_THROWS[n]!), v = new DataView(bytes.buffer), count = v.getUint16(0, true), knocks = v.getUint16(2, true), mirror = Math.random() < 0.5;
  // In the mirror the left die and the right one change places.
  const other = (die: number): number => (mirror && die > 0 ? 3 - die : die);
  const hits: Hit[] = [];
  for (let k = 0; k < knocks; k++) { const who = v.getUint8(7 + k * 4); hits.push({ at: v.getUint16(4 + k * 4, true), hard: v.getUint8(6 + k * 4) / 255, die: other(who & 3), floor: who > 3 }); }
  const poses = new Float32Array(count * 21), from = 4 + knocks * 4;
  for (let f = 0; f < count; f++) for (let die = 0; die < 3; die++) {
    const at = from + (f * 3 + other(die)) * 14, o = (f * 3 + die) * 7;
    for (let k = 0; k < 3; k++) poses[o + k] = v.getInt16(at + k * 2, true) / 1600;
    for (let k = 3; k < 7; k++) poses[o + k] = v.getInt16(at + k * 2, true) / 32767;
    if (mirror) { poses[o] = -poses[o]!; poses[o + 4] = -poses[o + 4]!; poses[o + 5] = -poses[o + 5]!; }
  }
  return { count, poses, hits };
}

interface Die {
  mesh: THREE.Mesh;
  /** What its six faces show. */
  sides: MarkedSide[];
  /** Its mark's enamel: which side is lit, its colour, how far it has filled and how much it gives off. */
  lit: { uFace: { value: THREE.Vector3 }; uTint: { value: THREE.Color }; uOn: { value: number }; uShine: { value: number } };
  pool: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** The colour its enamel is on its way to. */
  goal: THREE.Color;
  litAt: number;
}
/** A roll settled while the dice still hang, so that its sound can be made ahead. */
interface Plan { cast: Throw; shows: string[]; worths: number[]; kind: Kind; lives: number; order: number[]; ends: THREE.Vector3[]; lay: THREE.Quaternion[] }
interface Roll extends Plan {
  /** When it was let go; moved on while the scene waits for the sound. */
  t0: number; begun: number; heard: number; behind: number;
  /** For each die: where it was let go, how it is turned in its recording, and how far off that it hung. */
  from: THREE.Vector3[]; turn: THREE.Quaternion[]; off: THREE.Quaternion[];
  knocked: number; lit: number; summed: boolean; over: boolean;
}

const AT = 'varying vec3 vAt;\nvoid main() {\n\tvAt = ( modelMatrix * vec4( position, 1.0 ) ).xyz;\n\tgl_Position = projectionMatrix * viewMatrix * vec4( vAt, 1.0 );\n}';
const ON_DISC = 'varying vec2 vUv;\nvoid main() {\n\tvUv = uv;\n\tgl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );\n}';
// A grain finer than the eye, so that the slow fades do not show as bands.
const GRAIN = '\tgl_FragColor.rgb += ( fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5 ) / 255.0;\n';

export function createTrayDice(renderer: THREE.WebGLRenderer, opts: { width: number; height: number; fine: boolean; still: boolean; night: boolean; events: DiceEvents; track: TrayTrack }): TrayDice {
  const { events, still, night, track } = opts, look = LOOKS[night ? 'dark' : 'light'];
  let asked: number | null = null, alike: LivesMark | null = null;
  // The page's table the dice are dressed for, by where they hang, and its roll's colour; null: the Lucky Lives dice.
  let laid: FaceArt[][] | null = null, fill: string | null = null;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(look.stage);
  // Nothing ever comes nearer than this, and the nearer the start the coarser the depth of everything behind it.
  const camera = new THREE.PerspectiveCamera(34, 1, 4, 400);
  // One lamp high on the left, and the room's own light from all round.
  const sky = new THREE.HemisphereLight(0xffffff, 0x8b93a5, night ? 1.9 : 2.0), key = new THREE.DirectionalLight(0xfff6ea, night ? 3.2 : 2.2);
  key.position.set(-9, 30, 9);
  scene.add(sky, key);

  // The air: the page's colour, a soft light behind the hanging dice, darker towards the ground. And the
  // ground round the tray, which only shows as the camera comes down.
  const colour = (c: string): { value: THREE.Color } => ({ value: new THREE.Color(c) });
  const air = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uSky: colour(look.stage), uGlow: colour(look.glow), uGround: colour(look.ground) },
    vertexShader: AT,
    fragmentShader: `uniform vec3 uSky;\nuniform vec3 uGlow;\nuniform vec3 uGround;\nvarying vec3 vAt;\nvoid main() {\n\tvec3 away = vAt - vec3( 0.0, ${(HANG + 1).toFixed(1)}, -180.0 );\n\tgl_FragColor = vec4( mix( mix( uSky, uGround, smoothstep( 26.0, -40.0, vAt.y ) ), uGlow, exp( - dot( away, away ) / 1800.0 ) ), 1.0 );\n\t#include <colorspace_fragment>\n${GRAIN}}`.replace('smoothstep( 26.0, -40.0, vAt.y )', '( 1.0 - smoothstep( -40.0, 26.0, vAt.y ) )'),
  }));
  air.renderOrder = -2; air.frustumCulled = false;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(46, 48), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uPool: colour(look.pool), uShade: colour(look.shade), uShow: { value: 0 } },
    vertexShader: AT,
    fragmentShader: `uniform vec3 uPool;\nuniform vec3 uShade;\nuniform float uShow;\nvarying vec3 vAt;\nvoid main() {\n\tfloat far = length( vAt.xz ), pool = 1.0 - smoothstep( 9.0, 44.0, far );\n\tgl_FragColor = vec4( mix( uPool, uShade, 0.85 * ( 1.0 - smoothstep( 8.0, 12.5, far ) ) ), pool * pool * uShow );\n\t#include <colorspace_fragment>\n${GRAIN}}`,
  }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.72; ground.renderOrder = -1;
  scene.add(air, ground);

  // ---- The dice: one shape, its body's paint shared, its marks' paint its own ----
  const dieShape = shapeOf(LUCKY_DIE, DIE), dieBody = new THREE.BufferGeometry();
  const shades = new Float32Array(LUCKY_DIE.points * 3);
  // How shut in a point is was baked as a light, so it darkens as light does.
  dieShape.shade.forEach((v, i) => { shades.fill(v / 255, i * 3, i * 3 + 3); });
  dieBody.setAttribute('position', dieShape.position); dieBody.setAttribute('normal', dieShape.normal); dieBody.setAttribute('color', new THREE.BufferAttribute(shades, 3)); dieBody.setIndex(dieShape.index);
  dieBody.addGroup(0, LUCKY_DIE.counts[0]!, 0); dieBody.addGroup(LUCKY_DIE.counts[0]!, LUCKY_DIE.counts[1]!, 1);
  dieBody.boundingSphere = new THREE.Sphere(new THREE.Vector3(), DIE * 1.8);
  const skin = new THREE.MeshStandardMaterial({ color: new THREE.Color(...look.body), roughness: look.bodyRough, metalness: 0 });
  const poolShape = new THREE.CircleGeometry(2.7, 48);
  const dice: Die[] = SPOTS.map(() => {
    const lit: Die['lit'] = { uFace: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color() }, uOn: { value: 0 }, uShine: { value: 0 } };
    const marks = new THREE.MeshStandardMaterial({ color: new THREE.Color(...look.mark), roughness: look.markRough, metalness: 0, vertexColors: true });
    marks.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, lit);
      // A mark is cut a little way into its face, so all of it lies well out along the way that face looks.
      shader.vertexShader = 'uniform vec3 uFace;\nvarying float vLit;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvLit = step( ${(0.9 * DIE).toFixed(4)}, dot( position, uFace ) );`);
      // A counted mark is enamel lying in the cut: its colour is the paint's own, lit and shaded like the rest
      // of the die (owner 2027-01-01: neon is "too bright and is not complementing our dies").
      shader.fragmentShader = 'uniform vec3 uTint;\nuniform float uOn;\nuniform float uShine;\nvarying float vLit;\n' + shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix( diffuseColor.rgb, uTint * vColor.rgb, vLit * uOn );')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uTint * ( uShine * vLit * uOn );');
    };
    marks.customProgramCacheKey = () => 'enamel';
    const pool = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(poolShape, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTint: { value: new THREE.Color() }, uOn: { value: 0 } }, vertexShader: ON_DISC,
      fragmentShader: 'uniform vec3 uTint;\nuniform float uOn;\nvarying vec2 vUv;\nvoid main() {\n\tfloat glow = max( 0.0, 1.0 - length( vUv - 0.5 ) * 2.0 );\n\tgl_FragColor = vec4( uTint, glow * glow * uOn );\n\t#include <colorspace_fragment>\n}',
    }));
    pool.rotation.x = -Math.PI / 2; pool.visible = false; pool.renderOrder = 1;
    const mesh = new THREE.Mesh(dieBody, [skin, marks]);
    scene.add(mesh, pool);
    return { mesh, sides: LIVES_SIDES, lit, pool, goal: new THREE.Color(), litAt: -1 };
  });
  const bodies = dice.map((d) => d.mesh);

  // ---- The tray: one shape, each point told which of the five paints it wears ----
  const trayShape = shapeOf(TRAY, 1), trayBody = new THREE.BufferGeometry(), paint = new Float32Array(TRAY.points);
  for (let n = 0, from = 0; n < TRAY.counts.length; from += TRAY.counts[n]!, n++) for (let i = from; i < from + TRAY.counts[n]!; i++) paint[trayShape.index.getX(i)] = n;
  trayBody.setAttribute('position', trayShape.position); trayBody.setAttribute('normal', trayShape.normal); trayBody.setAttribute('paint', new THREE.BufferAttribute(paint, 1)); trayBody.setIndex(trayShape.index);
  const paints = [look.floor, look.line, look.rim, look.carve, look.spark].map((c) => new THREE.Color(c)), carve = paints[3]!, carveBase = carve.clone(), carveFull = new THREE.Color();
  // Where the swords cross, a colour that stands against theirs (owner 2027-01-01): amber on red, the count's blue on gold.
  const spark = paints[4]!, sparkBase = spark.clone(), sparkFull = new THREE.Color();
  // Shadows: one small picture of where the dice (red) and the rim (green) stand in the lamp's way, drawn each
  // frame, in place of a shadow map every point of the tray would read dozens of times (as in table.ts).
  const shadeMap = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: false });
  const shadeScene = new THREE.Scene(), shadeCam = new THREE.OrthographicCamera(-9, 9, 9, -9, 1, 60);
  shadeCam.position.copy(key.position); shadeCam.lookAt(0, 0, 0); shadeCam.updateMatrixWorld();
  const blocker = (c: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false });
  // Of the rim only what stands above the floor: its paint is also on the tray's underside, which lies across everything.
  const rimBody = new THREE.BufferGeometry(), rimFrom = TRAY.counts[0]! + TRAY.counts[1]!, standing: number[] = [];
  for (let i = rimFrom; i < rimFrom + TRAY.counts[2]!; i += 3) {
    const three = [0, 1, 2].map((k) => trayShape.index.getX(i + k));
    if (three.some((p) => trayShape.position.getY(p) > 0.02)) standing.push(...three);
  }
  rimBody.setAttribute('position', trayShape.position); rimBody.setIndex(standing);
  const rimBlock = new THREE.Mesh(rimBody, blocker(0x00ff00)), red = blocker(0xff0000);
  const blocks = dice.map(() => { const m = new THREE.Mesh(dieBody, red); m.frustumCulled = false; return m; });
  shadeScene.add(rimBlock, ...blocks);
  const toShade = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(shadeCam.projectionMatrix).multiply(shadeCam.matrixWorldInverse);
  const clay = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  clay.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uPaints: { value: paints }, tShade: { value: shadeMap.texture }, uShade: { value: toShade } });
    shader.vertexShader = 'attribute float paint;\nuniform vec3 uPaints[ 5 ];\nvarying vec3 vPaint;\nvarying vec3 vAt;\nvarying float vRim;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint = uPaints[ int( paint + 0.5 ) ];\nvRim = abs( paint - 2.0 ) < 0.5 ? 1.0 : 0.0;\nvAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    const near = '1.5 / 1024.0', wide = '3.6 / 1024.0';
    const reads = [[near, '0.4 * ' + near], ['- 0.4 * ' + near, near], ['- ' + near, '- 0.4 * ' + near], ['0.4 * ' + near, '- ' + near], [wide, '0.0'], ['- ' + wide, '0.0'], ['0.0', wide], ['0.0', '- ' + wide]].map(([x, y]) => `texture2D( tShade, shadeAt + vec2( ${x}, ${y} ) ).rg`).join(' + ');
    shader.fragmentShader = 'uniform sampler2D tShade;\nuniform mat4 uShade;\nvarying vec3 vPaint;\nvarying vec3 vAt;\nvarying float vRim;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vPaint;')
      .replace('#include <lights_fragment_begin>', [
        'vec2 shadeAt = ( uShade * vec4( vAt, 1.0 ) ).xy;',
        `vec2 dark = 0.125 * ( ${reads} );`,
        // The rim does not stand in its own way: only the dice shade it.
        'float lampLit = 1.0 - max( dark.r, dark.g * ( 1.0 - vRim ) );',
        THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= lampLit;'),
      ].join('\n'));
  };
  clay.customProgramCacheKey = () => 'tray';
  const tray = new THREE.Mesh(trayBody, clay);
  tray.frustumCulled = false;
  scene.add(tray);
  const shadows = (): void => {
    blocks.forEach((b, i) => { b.position.copy(bodies[i]!.position); b.quaternion.copy(bodies[i]!.quaternion); });
    renderer.setRenderTarget(shadeMap); renderer.setClearColor(0x000000, 1);
    renderer.render(shadeScene, shadeCam);
    renderer.setRenderTarget(null);
  };

  // ---- Rings that spread over the tray: where a die lands, from each die as it is counted, and a last wide one ----
  const ringShape = new THREE.CircleGeometry(1, 64);
  const rings = Array.from({ length: 8 }, () => {
    const mesh = new THREE.Mesh(ringShape, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTint: { value: new THREE.Color() }, uOn: { value: 0 }, uAt: { value: 0 } }, vertexShader: ON_DISC,
      fragmentShader: 'uniform vec3 uTint;\nuniform float uOn;\nuniform float uAt;\nvarying vec2 vUv;\nvoid main() {\n\tfloat r = length( vUv - 0.5 ) * 2.0;\n\tfloat crest = smoothstep( uAt - 0.24, uAt, r ) * ( 1.0 - smoothstep( uAt, uAt + 0.025, r ) );\n\tgl_FragColor = vec4( uTint, crest * crest * uOn );\n\t#include <colorspace_fragment>\n}',
    }));
    mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 1; mesh.visible = false;
    scene.add(mesh);
    return { mesh, from: 0, long: 1, strength: 0 };
  });
  let turnOf = 0;
  const ring = (now: number, x: number, z: number, reach: number, tint: string, strength: number, long: number): void => {
    if (still) return;
    const one = rings[turnOf++ % rings.length]!;
    one.mesh.visible = true; one.mesh.position.set(x, 0.04, z); one.mesh.scale.setScalar(reach);
    one.mesh.material.uniforms.uTint!.value.set(tint); one.mesh.material.uniforms.uOn!.value = 0;
    one.from = now; one.long = long; one.strength = strength;
  };

  // ---- The camera: face to face with the hanging dice, over the tray, and in on the dice that lie ----
  const size = { width: opts.width, height: opts.height, top: 0, foot: 0, shift: 0 };
  const aim = new THREE.Vector3(0, 0.6, 0), line = new THREE.Vector3(0, 1, 0.66).normalize();
  const faceFrom = new THREE.Vector3(), faceAt = new THREE.Vector3(), downFrom = new THREE.Vector3(), restFrom = new THREE.Vector3(), restAt = new THREE.Vector3(), lookAt = new THREE.Vector3(), spot = new THREE.Vector3();
  const edge = Array.from({ length: 24 }, (_, n) => new THREE.Vector3(TRAY_EDGE * Math.cos((n / 24) * Math.PI * 2), 0.66, TRAY_EDGE * Math.sin((n / 24) * Math.PI * 2)));
  /** Whether a place is in the part of the picture the words leave free. */
  const held = (x: number, y: number, z: number, side: number): boolean => {
    spot.set(x, y, z).project(camera);
    const aside = (2 * size.shift) / size.width;
    return Math.abs(spot.x - aside) < side * (1 - Math.abs(aside)) && spot.y < 1 - (2 * size.top) / size.height && spot.y > -1 + (2 * size.foot) / size.height;
  };
  let tipped = 0, closed = 0, fallen = 0;
  const view = (): void => {
    const along = smooth(tipped), near = smooth(closed);
    camera.position.lerpVectors(faceFrom, downFrom, along).lerp(restFrom, near);
    camera.lookAt(lookAt.lerpVectors(faceAt, aim, along).lerp(restAt, near));
    ground.material.uniforms.uShow!.value = along;
    ground.visible = tray.visible = along > 0.0005;
  };
  /** Where the camera comes in to for dice that lie at these places: as near as keeps all three well in the picture. */
  const closeIn = (ends: THREE.Vector3[]): void => {
    const far = downFrom.distanceTo(aim);
    restAt.set(0, 0, 0);
    for (const e of ends) restAt.add(e);
    restAt.multiplyScalar(1 / 3).setY(aim.y);
    for (let n = 0; n <= 12; n++) {
      restFrom.copy(restAt).addScaledVector(line, far * (0.62 + 0.02 * n));
      camera.position.copy(restFrom); camera.lookAt(restAt); camera.updateMatrixWorld();
      if (ends.every((e) => [-1.3, 1.3].every((dx) => [-1.3, 1.3].every((dz) => [0, 1.7].every((y) => held(e.x + dx, y, e.z + dz, 0.84)))))) break;
    }
  };
  const resize = (width: number, height: number, top: number, foot: number, shift = 0): void => {
    Object.assign(size, { width, height, top, foot, shift });
    renderer.setSize(width, height, false);
    sizePicture();
    camera.aspect = width / height;
    // The picture's middle is the middle of what the words leave free.
    camera.setViewOffset(width, height, -shift, (foot - top) / 2, width, height);
    camera.updateProjectionMatrix();
    for (let far = 10; far < 140; far += 0.5) {
      camera.position.copy(aim).addScaledVector(line, far); camera.lookAt(aim); camera.updateMatrixWorld();
      if (edge.every((p) => held(p.x, p.y, p.z, 0.97))) break;
    }
    downFrom.copy(camera.position);
    // Back until the three fill a good half of the picture's width, and no die more than a quarter of its height.
    // The tray is not to be seen until they are let go, so on a tall screen the camera looks up just enough to leave it out.
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), far = Math.max(REACH / (0.82 * half * camera.aspect * (1 - Math.abs(2 * shift) / width)), (2.9 / 0.27 / (2 * half)) * (height / Math.max(1, height - top - foot)) * 0.8);
    faceFrom.set(0, HANG + 0.4, far);
    for (let up = 0; up <= far * 0.2; up += 0.1) {
      faceAt.set(0, HANG + up, 0);
      camera.position.copy(faceFrom); camera.lookAt(faceAt); camera.updateMatrixWorld();
      if (edge.every((p) => spot.copy(p).project(camera).y < -1.02)) break;
    }
    if (live) closeIn(live.ends);
    view();
  };

  // ---- The roll ----
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), lean = new THREE.Quaternion(), basis = new THREE.Matrix4(), basisTo = new THREE.Matrix4(), va = new THREE.Vector3(), vb = new THREE.Vector3();
  const ON_CORNER = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 1, 1).normalize(), UP), ACROSS = new THREE.Vector3(1, 0, 0);
  const yaw = SPOTS.map(() => Math.random() * 6.28);
  /** A hanging die stands on a corner and turns like a top, each the other way from its neighbour, drifting a little round its spot. */
  const hanging = (i: number, now: number, at: THREE.Vector3, turn: THREE.Quaternion): void => {
    const [x, y, z] = SPOTS[i]!, t = still ? 0 : now / 1000, drift = still ? 0 : 1;
    at.set(x + drift * 0.13 * Math.cos(t * 0.8 + i * 2.1), HANG + y + drift * 0.17 * Math.sin(t * 1.3 + i * 1.9), z);
    turn.setFromAxisAngle(UP, yaw[i]! + t * 0.9 * (i % 2 ? -1 : 1)).multiply(ON_CORNER).premultiply(lean.setFromAxisAngle(ACROSS, 0.1 * Math.sin(t * 1.1 + i * 2.3)));
  };
  let live: Roll | null = null, lifted = -1, last = 0;
  const liftFrom = dice.map(() => ({ at: new THREE.Vector3(), turn: new THREE.Quaternion() }));
  const hang = (now: number, gather: boolean): void => {
    live = null;
    for (const d of dice) d.litAt = -1;
    lifted = gather && !still ? now : -1;
    if (lifted >= 0) dice.forEach((d, i) => { liftFrom[i]!.at.copy(d.mesh.position); liftFrom[i]!.turn.copy(d.mesh.quaternion); });
    else {
      tipped = closed = 0;
      for (const d of dice) { d.lit.uOn.value = 0; d.pool.visible = false; }
      carve.copy(carveBase); spark.copy(sparkBase);
      for (const r of rings) r.mesh.visible = false;
      view();
    }
    fallen = 0;
  };
  /** How a die has to be turned in its recording so that it comes to rest with `mark` up and, as near as quarter turns allow, upright to the camera. */
  const turnFor = (sides: MarkedSide[], mark: string, end: THREE.Quaternion): { turn: THREE.Quaternion; out: THREE.Vector3 } => {
    const side = pick(sides.filter((s) => s.mark === mark));
    const top = AXES.reduce((a, b) => (va.copy(b).applyQuaternion(end).y > vb.copy(a).applyQuaternion(end).y ? b : a));
    const back = AXES.filter((a) => Math.abs(a.dot(top)) < 0.5).reduce((a, b) => (va.copy(b).applyQuaternion(end).z < vb.copy(a).applyQuaternion(end).z ? b : a));
    basis.makeBasis(side.out, side.top, va.crossVectors(side.out, side.top)).transpose();
    basisTo.makeBasis(top, back, vb.crossVectors(top, back));
    return { turn: new THREE.Quaternion().setFromRotationMatrix(basisTo.multiply(basis)), out: side.out };
  };
  /** Die `i` in the throw at frame `f` (and a part of one). */
  const pose = (t: Throw, i: number, f: number, at: THREE.Vector3, turn: THREE.Quaternion): void => {
    const i0 = Math.floor(f), a = (i0 * 3 + i) * 7, b = (Math.min(t.count - 1, i0 + 1) * 3 + i) * 7, mix = f - i0, p = t.poses;
    at.set(p[a]! + (p[b]! - p[a]!) * mix, p[a + 1]! + (p[b + 1]! - p[a + 1]!) * mix, p[a + 2]! + (p[b + 2]! - p[a + 2]!) * mix);
    turn.set(p[a + 3]!, p[a + 4]!, p[a + 5]!, p[a + 6]!).slerp(qb.set(p[b + 3]!, p[b + 4]!, p[b + 5]!, p[b + 6]!), mix).normalize();
  };
  const lengthOf = (cast: Throw): number => ((cast.count - 1) / 60) * 1000;
  /** What the roll will sound like: the throw's own knocks, then the count on its beats. */
  const score = ({ cast, kind, order }: Plan): Note[] => {
    const notes: Note[] = [], lies = lengthOf(cast), some = (near: number): number => near * (0.95 + Math.random() * 0.1);
    if (still) return [{ at: 0, sound: kind, loud: 1, speed: 1 }];
    // Only the knocks that tell the throw are heard (owner 2027-01-01: "subtle ... I don't want them to be too much
    // noise"): the hardest few, and never two in the same blink.
    const struck: Hit[] = [];
    for (const h of [...cast.hits].sort((a, b) => b.hard - a.hard)) if (struck.length < HEARD && h.hard > 0.07 && struck.every((s) => Math.abs(s.at - h.at) >= 75)) struck.push(h);
    for (const h of struck) {
      pose(cast, h.die, Math.min(cast.count - 1, (h.at * 60) / 1000), va, qa);
      const met = cast.hits.some((o) => !o.floor && o.die !== h.die && Math.abs(o.at - h.at) < 10), sound = h.floor ? pick(['floor0', 'floor1', 'floor2'] as const) : met || Math.hypot(va.x, va.z) < 5 ? pick(['clack0', 'clack1'] as const) : 'rim';
      notes.push({ at: h.at, sound, loud: Math.min(1, 0.12 + 0.88 * h.hard), speed: some(1) });
    }
    // The count climbs with the dice; a dud's stays on the one low note.
    order.forEach((_, n) => notes.push({ at: lies + FIRST + n * BEAT, sound: kind === 'dud' ? 'count0' : (['count0', 'count1', 'count2'] as const)[n]!, loud: 1, speed: 1 }));
    notes.push({ at: lies + TOTAL, sound: kind, loud: 1, speed: 1 });
    return notes;
  };
  let plan: Plan | null = null;
  const settle = (): void => {
    const cast = recorded(), marks = alike ? [alike, alike, alike] : marksFor(asked), kind: Kind = laid ? 'sum' : kindOf(marks);
    const ends = dice.map(() => new THREE.Vector3()), lay = dice.map(() => new THREE.Quaternion());
    dice.forEach((_, i) => pose(cast, i, cast.count - 1, ends[i]!, lay[i]!));
    // From left to right as they lie; on a table the die at the top, the role, before the other two.
    const order = [0, 1, 2].sort((a, b) => (laid ? Number(b === 0) - Number(a === 0) : 0) || ends[a]!.x - ends[b]!.x);
    plan = { cast, shows: marks, worths: marks.map((m) => LIVES_WORTH[m]), kind, lives: livesOf(marks), ends, lay, order };
    track.ready(score(plan));
  };
  const hold = (now: number, gather = false): void => { hang(now, gather); settle(); };

  // ---- What the dice carry ----
  const wear = (i: number, shape: THREE.BufferGeometry, sides: MarkedSide[]): void => {
    const d = dice[i]!, was = d.mesh.geometry;
    d.mesh.geometry = blocks[i]!.geometry = shape; d.sides = sides;
    if (was !== dieBody && was !== shape) was.dispose();
  };
  const carry = (i: number, six: FaceArt[]): void => wear(i, dieWith(six, DIE), SIDES.map((side, n) => ({ ...side, mark: markOf(six[n]!) })));
  const ask = (lives: number | null, mark: LivesMark | null = null): void => {
    asked = lives; alike = mark;
    if (laid) { laid = null; dice.forEach((_, i) => wear(i, dieBody, LIVES_SIDES)); }
  };
  const landOn = (lives: number): void => { if (!live && !laid) { asked = lives; settle(); } };
  const table = (faces: TableFaces): void => {
    // Each die starts its round at another mark, so that the two with the same names do not hang alike. Of more than six, any six.
    laid = PLACE.map((from, i) => { const all = faces[from]!, first = all.length > 6 ? Math.floor(Math.random() * all.length) : i % all.length; return SIDES.map((_, n) => all[(first + n) % all.length]!); });
    laid.forEach((six, i) => carry(i, six));
  };
  const rollTable = (shows: readonly [FaceArt, FaceArt, FaceArt], colour: string, now: number): void => {
    if (live || !plan || !laid) return;
    const ends = PLACE.map((from) => shows[from]!);
    ends.forEach((art, i) => {
      const six = laid![i]!;
      if (six.some((a) => markOf(a) === markOf(art))) return;
      // It is not on the die (more than six tonight): it takes the face that looks furthest away from you.
      const away = SIDES.map(({ out }, n) => ({ n, z: va.copy(out).applyQuaternion(dice[i]!.mesh.quaternion).z })).reduce((a, b) => (b.z < a.z ? b : a)).n;
      six[away] = art; carry(i, six);
    });
    plan.shows = ends.map(markOf); fill = colour;
    roll(now);
  };
  const roll = (now: number): void => {
    if (live || !plan) return;
    lifted = -1; fallen = 0;
    const { cast, shows, order, ends, lay } = plan;
    if (!laid) fill = null;
    const counted = fill ?? look.count;
    const from: THREE.Vector3[] = [], turn: THREE.Quaternion[] = [], off: THREE.Quaternion[] = [];
    dice.forEach((d, i) => {
      const end = ends[i]!, how = turnFor(d.sides, shows[i]!, lay[i]!);
      pose(cast, i, 0, va, qa);
      from.push(d.mesh.position.clone().sub(va)); turn.push(how.turn);
      // What is between how it hangs and how its recording begins; it is let go of during the fall.
      off.push(qa.multiply(how.turn).invert().multiply(d.mesh.quaternion).normalize().clone());
      d.lit.uFace.value.copy(how.out); enamel(counted, d.goal, fill ? ROLE_DEEP : undefined); d.lit.uTint.value.copy(d.goal); d.lit.uOn.value = 0; d.litAt = -1;
      d.pool.material.uniforms.uTint!.value.set(counted); d.pool.position.set(end.x, 0.03, end.z);
    });
    closeIn(ends); view();
    live = { ...plan, from, turn, off, t0: now - (still ? lengthOf(cast) + TOTAL + 1 : 0), begun: now, heard: still ? LISTEN.length : 0, behind: 0, knocked: 0, lit: 0, summed: false, over: false };
    plan = null;
    if (still) { live.knocked = cast.hits.length; tipped = closed = 1; view(); }
    track.play();
    events.toss(laid ? order.map((i) => PLACE[i]!) : order);
  };
  const tone = { h: 0, s: 0, l: 0 };
  /** The enamel itself. On the dark die the room's light pales a soft colour, so it is mixed deeper than the colour the words are written in. */
  const enamel = (colour: string, into: THREE.Color, deep = 0.74): THREE.Color => {
    into.set(colour);
    if (night) { into.getHSL(tone, THREE.SRGBColorSpace); into.setHSL(tone.h, Math.min(1, tone.s * 1.12), tone.l * deep, THREE.SRGBColorSpace); }
    return into;
  };

  const towards = (from: number, goal: number, speed: number, dt: number): number => { const next = still ? goal : from + (goal - from) * (1 - Math.exp(-dt * speed)); return Math.abs(goal - next) < 0.0005 ? goal : next; };
  const frame = (now: number): void => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    let goal = 0, lying = 0, filled = 0;
    if (!live) {
      const along = lifted < 0 ? 1 : smooth(clamp((now - lifted) / TRAY_LIFT));
      dice.forEach((d, i) => {
        hanging(i, now, d.mesh.position, d.mesh.quaternion);
        if (along < 1) { d.mesh.position.lerpVectors(liftFrom[i]!.at, va.copy(d.mesh.position), along); d.mesh.quaternion.copy(qa.copy(liftFrom[i]!.turn).slerp(d.mesh.quaternion, along)); }
      });
      if (along === 1) lifted = -1;
    } else {
      const L = live;
      // Fall in with the sound, if it has started late.
      if (L.heard < LISTEN.length && now - L.begun >= LISTEN[L.heard]!) { L.heard++; const late = track.late(); if (late !== null) L.behind = Math.max(0, Math.min(LATEST, late)); }
      const wait = L.behind - (L.t0 - L.begun);
      if (!still && wait > 0) L.t0 += Math.min(wait, dt * 1000 * SLOWER);
      const ms = Math.max(0, now - L.t0), simMs = lengthOf(L.cast), f = Math.min(L.cast.count - 1, (ms * 60) / 1000), ease = smooth(clamp(ms / 700));
      let high = 0;
      dice.forEach((d, i) => {
        pose(L.cast, i, f, d.mesh.position, d.mesh.quaternion);
        d.mesh.quaternion.multiply(L.turn[i]!);
        if (ease < 1) { d.mesh.position.addScaledVector(L.from[i]!, 1 - ease); d.mesh.quaternion.multiply(qa.copy(L.off[i]!).slerp(qb.identity(), ease)); }
        high += d.mesh.position.y / 3;
      });
      for (; L.knocked < L.cast.hits.length && L.cast.hits[L.knocked]!.at <= ms; L.knocked++) {
        const h = L.cast.hits[L.knocked]!, at = dice[h.die]!.mesh.position;
        events.knock(h.hard);
        if (h.floor && h.hard > 0.17) ring(now, at.x, at.z, 1.4 + h.hard * 2.7, look.ripple, Math.max(0.16, Math.min(0.6, h.hard * 0.9)), 750);
      }
      fallen = Math.max(fallen, clamp(1 - (high - DIE) / (HANG - DIE)));
      goal = fallen;
      if (ms >= simMs - AHEAD) goal = lying = 1;
      if (ms >= simMs) {
        const since = ms - simMs;
        while (L.lit < 3 && since >= FIRST + L.lit * BEAT) {
          const i = L.order[L.lit]!, d = dice[i]!;
          L.lit++;
          d.litAt = now; d.pool.visible = true;
          ring(now, L.ends[i]!.x, L.ends[i]!.z, 3.2, fill ?? look.count, night ? 0.26 : 0.22, 900);
          events.lit(L.order.slice(0, L.lit).map((j) => L.worths[j]!));
        }
        const sum = since - TOTAL;
        if (sum >= 0 && !L.summed) {
          L.summed = true;
          // The tray answers: a wide ring from its middle. On three of a kind the dice change colour and Arena's
          // mark fills with it; on a table it fills with the roll's own colour.
          const three = L.kind === 'sum' ? null : L.kind, full = fill ?? (three && look[three]);
          ring(now, 0, 0, 7, full ?? look.ripple, full ? 0.6 : 0.4, 1300);
          if (full) enamel(full, carveFull, fill ? ROLE_DEEP : undefined);
          // The spark is gold, as in Arena's own mark; on a colour near gold it is the count's blue (owner 2027-01-01).
          if (fill) { spareColour.set(fill).getHSL(tone, THREE.SRGBColorSpace); enamel(look[tone.h > 0.05 && tone.h < 0.19 ? 'count' : 'amber'], sparkFull); }
          if (three) { enamel(look[three === 'lucky' ? 'count' : 'amber'], sparkFull); for (const d of dice) { enamel(look[three], d.goal); d.litAt = now; } }
          events.total(L.kind, L.lives);
        }
        if (L.summed && (fill || L.kind !== 'sum')) filled = FILL;
        if (!L.over && sum >= OVER) { L.over = true; events.over(); }
      }
    }
    // Enamel, pools, rings and the carved mark, each on its way to where it should be.
    const turning = still ? 1 : 1 - Math.exp(-dt * TURN);
    for (const d of dice) {
      const on = towards(d.lit.uOn.value, d.litAt >= 0 ? 1 : 0, POUR, dt), flash = d.litAt >= 0 && !still ? Math.exp(-(now - d.litAt) / 260) : 0;
      d.lit.uOn.value = on; d.lit.uShine.value = PULSE * flash;
      d.lit.uTint.value.lerp(d.goal, turning); d.pool.material.uniforms.uTint!.value.lerp(d.goal, turning);
      d.pool.visible = on > 0; d.pool.material.uniforms.uOn!.value = on * (night ? 0.2 : 0.16) * (1 + 0.3 * flash);
    }
    for (const r of rings) {
      if (!r.mesh.visible) continue;
      const along = Math.max(0, (now - r.from) / r.long), left = 1 - along;
      if (along >= 1) { r.mesh.visible = false; continue; }
      r.mesh.material.uniforms.uAt!.value = 0.08 + 0.9 * (1 - left * left); r.mesh.material.uniforms.uOn!.value = r.strength * left * left;
    }
    const pour = still ? 1 : 1 - Math.exp(-dt * 5);
    carve.lerp(spareColour.copy(carveBase).lerp(carveFull, filled), pour);
    spark.lerp(spareColour.copy(sparkBase).lerp(sparkFull, filled / FILL), pour);
    // The camera follows the dice: down with them as they fall, in on them once they lie, back up as they are lifted.
    const was = tipped + closed * 2;
    tipped = towards(tipped, goal, goal > tipped ? 7 : 4.5, dt);
    closed = towards(closed, lying, lying ? 3.2 : 6, dt);
    if (tipped + closed * 2 !== was) view();
    draw();
  };
  const spareColour = new THREE.Color();
  // A phone's own surface neither smooths edges nor keeps depth finer than a mark is cut (owner 2027-01-01: "the
  // etched in skull and the swords ... not high quality"). So with `fine` the scene is drawn into a picture of
  // ours, `finer` times the screen's pixels each way, and laid on the screen from there, each of its pixels the
  // middle of the fine ones it covers. A browser smooths by itself and is drawn to directly.
  let finer = 1;
  const picture = opts.fine ? new THREE.WebGLRenderTarget(1, 1, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }) : null;
  if (picture) {
    // Drawn as the screen is, in the screen's own colours (three.js keeps that for this mark), and stored as they are.
    Object.assign(picture, { isXRRenderTarget: true });
    picture.texture.colorSpace = THREE.SRGBColorSpace; picture.texture.internalFormat = 'RGBA8';
  }
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tPicture: { value: picture?.texture ?? null }, uStep: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 vUv;\nvoid main() {\n\tvUv = uv;\n\tgl_Position = vec4( position.xy, 0.0, 1.0 );\n}',
    fragmentShader: 'uniform sampler2D tPicture;\nuniform vec2 uStep;\nvarying vec2 vUv;\nvoid main() {\n\tgl_FragColor = vec4( 0.25 * ( texture2D( tPicture, vUv + uStep ).rgb + texture2D( tPicture, vUv - uStep ).rgb + texture2D( tPicture, vUv + vec2( uStep.x, - uStep.y ) ).rgb + texture2D( tPicture, vUv + vec2( - uStep.x, uStep.y ) ).rgb ), 1.0 );\n}',
  }));
  sheet.frustumCulled = false;
  const sheetScene = new THREE.Scene(), sheetCam = new THREE.Camera();
  sheetScene.add(sheet);
  const sizePicture = (): void => {
    if (!picture) return;
    picture.setSize(Math.round(size.width * finer), Math.round(size.height * finer));
    // Four reads a quarter of a screen pixel out; where the picture is no finer than the screen, one place.
    const out = finer > 1 ? 0.25 : 0;
    sheet.material.uniforms.uStep!.value.set(out / size.width, out / size.height);
  };
  const expose = (): void => {
    renderer.setRenderTarget(picture);
    renderer.render(scene, camera);
    if (!picture) return;
    renderer.setRenderTarget(null);
    renderer.render(sheetScene, sheetCam);
  };
  const draw = (): void => {
    renderer.toneMappingExposure = night ? 1.15 : 1.1;
    if (tray.visible) shadows();
    expose();
  };
  /** How fine this phone can draw in time: the tray, which is most of the work, drawn small and at the screen's size, each waited for. */
  const tune = (): void => {
    if (!picture) return;
    const gl = renderer.getContext(), pixel = new Uint8Array(4), was = [tipped, closed] as const;
    const took = (at: number): number => {
      finer = at; sizePicture();
      let best = Infinity;
      for (let n = 0; n < 3; n++) { const from = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); best = Math.min(best, performance.now() - from); }
      return best;
    };
    tipped = 1; closed = 0; view();
    const all = size.width * size.height, each = Math.max(1e-9, (took(1) - took(0.3)) / (all * (1 - 0.09)));
    finer = Math.max(COARSEST, Math.min(FINEST, Math.sqrt(Math.min(MOST, FILL_MS / each) / all)));
    if (__DEV__) console.log('[dice] ' + (each * all).toFixed(1) + ' ms to fill the screen once; drawn ' + finer.toFixed(2) + ' times as fine');
    sizePicture();
    [tipped, closed] = was; view();
  };

  resize(opts.width, opts.height, 0, 0);
  hang(0, false);
  const things: THREE.Object3D[] = [air, ground, tray, ...bodies, ...dice.map((d) => d.pool), ...rings.map((r) => r.mesh)];
  const only = (seen: THREE.Object3D[]) => (): void => {
    const were = things.map((t) => t.visible);
    for (const t of things) { t.visible = seen.includes(t); }
    const culled = seen.map((t) => t.frustumCulled);
    for (const t of seen) t.frustumCulled = false;
    expose();
    seen.forEach((t, i) => { t.frustumCulled = culled[i]!; });
    things.forEach((t, i) => { t.visible = were[i]!; });
  };
  const warm = [shadows, only([air, ground]), only(bodies), only([tray]), only([dice[0]!.pool, rings[0]!.mesh]), tune];
  return { frame, resize, roll, hold, ask, landOn, table, rollTable, warm };
}
