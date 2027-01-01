import * as THREE from 'three';

import { BEBAS_EM, BEBAS_GLYPHS, BEBAS_KERN } from '@/src/core/cards/bebasGlyphs';
import { bytesOf } from '@/src/core/dice/bytes';
import { BODY, ROLE_TILES, type PackedShape } from '@/src/core/dice/trayModel';

/**
 * What a die on a page's table carries: a mark by the app's name for its icon, in a colour, or letters. Whose
 * names and which roles is only known here, so such a die is put together in the app: the body modelled in
 * Blender without its six flat faces, and a tile for each face with its mark cut into it. The role marks' tiles
 * are Blender's too (trayModel.ts); a tile of letters is cut here, from the font's own outlines, as deep and
 * shaded as the modelled ones. So any name gets its dice by itself (owner 2027-01-01: "we'll eventually have
 * more players ... I don't need to do another blender every time").
 */
export type FaceArt = { icon: string; colour: string } | { letters: string };

// How deep a mark is cut, half the flat of a face, and how shut in a cut's floor and its walls' top and foot are, all as modelled.
// (The flat to the same whole 32,767th as the body's own corners, or specks show through where the two meet.)
const DEEP = 0.07, FLAT = Math.round(0.8 * 32767) / 32767, FLOOR = 0.723, WALL_TOP = 0.5, WALL_FOOT = 0.33;
// Letters as large as fit: how wide, how tall, and what is left between two of them, in ems.
const WIDE = 1.28, TALL = 1.14, CAP = 0.7, BETWEEN = 0.03;
/** An icon the model has no tile for: the plain ringed dot, as in the app's lists. */
const PLAIN = 'circle-dot';

type Point = [x: number, y: number];
/** A tile, or a die: its points, which way each faces and how shut in it is, and its triangles, the body's paint and the marks'. */
interface Shape { position: number[]; normal: number[]; shade: number[]; body: number[]; mark: number[] }

/** What is the same on two faces is the same mark. */
export const markOf = (art: FaceArt): string => ('letters' in art ? 'letters ' + art.letters : art.icon in ROLE_TILES ? art.icon : PLAIN);

function opened(packed: PackedShape): Shape {
  const index = [...new Uint16Array(bytesOf(packed.index).buffer)], shade = bytesOf(packed.shade);
  return {
    position: [...new Int16Array(bytesOf(packed.position).buffer)].map((v) => (v / 32767) * packed.reach),
    normal: [...new Int8Array(bytesOf(packed.normal).buffer)].map((v) => v / 127),
    shade: Array.from({ length: packed.points }, (_, i) => (shade.length ? shade[i]! / 255 : 1)),
    body: index.slice(0, packed.counts[0]), mark: index.slice(packed.counts[0]),
  };
}

/** A font's path as closed outlines, its curves as short lines. */
function outlinesOf(path: string): Point[][] {
  const found: Point[][] = [];
  let here: Point[] = [], cmd = '', nums: number[] = [];
  const add = (x: number, y: number): void => { const was = here[here.length - 1]; if (!was || Math.hypot(was[0] - x, was[1] - y) > 0.01) here.push([x, y]); };
  const finish = (): void => {
    const first = here[0], last = here[here.length - 1];
    if (first && last && here.length > 1 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.01) here.pop();
    if (here.length > 2) found.push(here);
    here = [];
  };
  for (const [t] of path.matchAll(/[MLQCZ]|-?\d+/g)) {
    if (t >= 'A') { cmd = t; nums = []; if (t === 'Z') finish(); continue; }
    nums.push(Number(t));
    if (nums.length < (cmd === 'Q' ? 4 : cmd === 'C' ? 6 : 2)) continue;
    const from = here[here.length - 1] ?? [0, 0], to: Point = [nums[nums.length - 2]!, nums[nums.length - 1]!];
    for (let n = 1, steps = cmd === 'Q' || cmd === 'C' ? 6 : 1; n <= steps; n++) {
      const t1 = n / steps, t0 = 1 - t1;
      const at = (k: 0 | 1): number => cmd === 'Q' ? t0 * t0 * from[k] + 2 * t0 * t1 * nums[k]! + t1 * t1 * to[k]
        : cmd === 'C' ? t0 ** 3 * from[k] + 3 * t0 * t0 * t1 * nums[k]! + 3 * t0 * t1 * t1 * nums[2 + k]! + t1 ** 3 * to[k] : to[k];
      add(at(0), at(1));
    }
    nums = [];
  }
  return found;
}

const inside = ([x, y]: Point, ring: Point[]): boolean => ring.reduce((odd, [x1, y1], i) => { const [x0, y0] = ring[(i || ring.length) - 1]!; return y1 > y !== y0 > y && x < ((x0 - x1) * (y - y1)) / (y0 - y1) + x1 ? !odd : odd; }, false);
const areaOf = (ring: Point[]): number => ring.reduce((sum, [x, y], i) => { const [x1, y1] = ring[(i + 1) % ring.length]!; return sum + x * y1 - x1 * y; }, 0) / 2;

/** The tile with these outlines cut into it; one lying inside another is left standing in it. */
function cutTile(rings: Point[][]): Shape {
  const made: Shape = { position: [], normal: [], shade: [], body: [], mark: [] };
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, shade: number): number => { made.position.push(x, y, z); made.normal.push(nx, ny, nz); return made.shade.push(shade) - 1; };
  const flat = (ring: Point[], holes: Point[][], z: number, shade: number, into: number[]): void => {
    const points = [ring, ...holes].flat(), at = points.map(([x, y]) => put(x, y, z, 0, 0, 1, shade)), plane = (r: Point[]): THREE.Vector2[] => r.map(([x, y]) => new THREE.Vector2(x, y));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(plane(ring), holes.map(plane)) as [number, number, number][]) {
      const up = areaOf([points[a]!, points[b]!, points[c]!]) > 0;
      into.push(at[a]!, at[up ? b : c]!, at[up ? c : b]!);
    }
  };
  // Every outline runs with what is cut away on its left: a cut anticlockwise, what stands in it clockwise.
  const sorted = rings.map((ring) => {
    const standing = rings.filter((other) => other !== ring && inside(ring[0]!, other)).length % 2 === 1;
    return { ring: areaOf(ring) > 0 === standing ? [...ring].reverse() : ring, standing };
  });
  const cuts = sorted.filter((s) => !s.standing).map((s) => s.ring), stands = sorted.filter((s) => s.standing).map((s) => s.ring);
  flat([[-FLAT, -FLAT], [FLAT, -FLAT], [FLAT, FLAT], [-FLAT, FLAT]], cuts, 1, 1, made.body);
  for (const ring of stands) flat(ring, [], 1, 1, made.body);
  for (const ring of cuts) flat(ring, stands.filter((s) => inside(s[0]!, ring)), 1 - DEEP, FLOOR, made.mark);
  for (const { ring } of sorted) {
    const facing = ring.map(([x, y], i): Point => { const [x1, y1] = ring[(i + 1) % ring.length]!, long = Math.hypot(x1 - x, y1 - y); return [-(y1 - y) / long, (x1 - x) / long]; });
    // Smooth round a curve, sharp at a corner (38 degrees, as modelled).
    const met = (a: Point, b: Point): Point => { if (a[0] * b[0] + a[1] * b[1] < 0.788) return a; const long = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / long, (a[1] + b[1]) / long]; };
    ring.forEach((from, i) => {
      const n = ring.length, to = ring[(i + 1) % n]!, [ax, ay] = met(facing[i]!, facing[(i + n - 1) % n]!), [bx, by] = met(facing[i]!, facing[(i + 1) % n]!);
      const a = put(...from, 1, ax, ay, 0, WALL_TOP), b = put(...to, 1, bx, by, 0, WALL_TOP), c = put(...to, 1 - DEEP, bx, by, 0, WALL_FOOT), d = put(...from, 1 - DEEP, ax, ay, 0, WALL_FOOT);
      made.mark.push(a, c, d, a, b, c);
    });
  }
  return made;
}

function lettersTile(text: string): Shape {
  const rings: Point[][] = [];
  let pen = 0, before = '';
  for (const ch of text) {
    const glyph = BEBAS_GLYPHS[ch];
    if (!glyph) continue;
    if (before) pen += (BEBAS_KERN[before + ch] ?? 0) + BETWEEN * BEBAS_EM;
    for (const ring of outlinesOf(glyph[1])) rings.push(ring.map(([x, y]) => [x + pen, -y]));
    pen += glyph[0]; before = ch;
  }
  const xs = rings.flat().map(([x]) => x), left = Math.min(...xs), right = Math.max(...xs), k = Math.min(WIDE / (right - left), TALL / (CAP * BEBAS_EM));
  return cutTile(rings.map((ring) => ring.map(([x, y]): Point => [(x - (left + right) / 2) * k, (y - (CAP * BEBAS_EM) / 2) * k])));
}
const round = (r: number): Point[] => Array.from({ length: 48 }, (_, n) => [r * Math.cos((n / 24) * Math.PI), r * Math.sin((n / 24) * Math.PI)]);

const tiles = new Map<string, Shape>();
function tileOf(art: FaceArt): Shape {
  const mark = markOf(art), known = tiles.get(mark);
  if (known) return known;
  const made = 'letters' in art ? lettersTile(art.letters) : mark === PLAIN ? cutTile([round(0.64), round(0.5), round(0.2)]) : opened(ROLE_TILES[mark]!);
  tiles.set(mark, made);
  return made;
}

/** Which way a face looks, and which way its mark's top points. */
export interface Side { out: THREE.Vector3; top: THREE.Vector3 }
const way = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** A die's faces in the order marks are given out, so that two or three of them never share a corner with themselves. */
export const SIDES: Side[] = [
  { out: way(0, 1, 0), top: way(0, 0, -1) }, { out: way(0, 0, 1), top: way(0, 1, 0) }, { out: way(1, 0, 0), top: way(0, 1, 0) },
  { out: way(0, -1, 0), top: way(0, 0, 1) }, { out: way(0, 0, -1), top: way(0, 1, 0) }, { out: way(-1, 0, 0), top: way(0, 1, 0) },
];

let body: Shape | null = null;
/** A die with these six on its faces (in SIDES' order), `size` from its middle to a face: its body's triangles first, then its marks'. */
export function dieWith(faces: FaceArt[], size: number): THREE.BufferGeometry {
  body ??= opened(BODY);
  const parts: [Shape, Side | null][] = [[body, null], ...faces.map((art, n): [Shape, Side] => [tileOf(art), SIDES[n]!])];
  const points = parts.reduce((n, [s]) => n + s.shade.length, 0), position = new Float32Array(points * 3), normal = new Float32Array(points * 3), colour = new Float32Array(points * 3), bodies: number[] = [], marks: number[] = [];
  let from = 0;
  const right = way(0, 0, 0);
  for (const [s, side] of parts) {
    if (side) right.crossVectors(side.top, side.out);
    for (const [list, into, k] of [[s.position, position, size], [s.normal, normal, 1]] as const) for (let i = 0; i < list.length; i += 3) {
      const x = list[i]! * k, y = list[i + 1]! * k, z = list[i + 2]! * k, o = from * 3 + i;
      into[o] = side ? right.x * x + side.top.x * y + side.out.x * z : x;
      into[o + 1] = side ? right.y * x + side.top.y * y + side.out.y * z : y;
      into[o + 2] = side ? right.z * x + side.top.z * y + side.out.z * z : z;
    }
    s.shade.forEach((v, i) => colour.fill(v, (from + i) * 3, (from + i) * 3 + 3));
    for (const i of s.body) bodies.push(from + i);
    for (const i of s.mark) marks.push(from + i);
    from += s.shade.length;
  }
  const made = new THREE.BufferGeometry();
  made.setAttribute('position', new THREE.BufferAttribute(position, 3)); made.setAttribute('normal', new THREE.BufferAttribute(normal, 3)); made.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  made.setIndex(new THREE.BufferAttribute(new Uint16Array([...bodies, ...marks]), 1));
  made.addGroup(0, bodies.length, 0); made.addGroup(bodies.length, marks.length, 1);
  made.boundingSphere = new THREE.Sphere(way(0, 0, 0), size * 1.8);
  return made;
}
