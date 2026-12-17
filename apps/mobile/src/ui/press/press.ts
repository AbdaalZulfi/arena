import { GLYPHS, KERNING } from '@/src/ui/press/glyphs';

/**
 * The poster press (PLAN.md 8.8): wood type set as wide as the sheet, and portraits as ink dots. Pure
 * geometry, no views: a screen draws the shapes with react-native-svg, and the same shapes become the
 * shared picture.
 */

/** The inks. A poster is a print: the same in the light and the dark theme. */
export const INK = {
  sheet: '#111827',
  paper: '#F9FAFB',
  gold: '#FBBF24',
  red: '#F87171',
  faint: '#6B7688',
  loss: '#3B475A',
  /** The hairline round a print on the page (the poster's frame). */
  edge: '#243044',
} as const;

/** A filled shape, or (width set) round dots of that size. */
export interface Shape {
  d: string;
  ink: string;
  width?: number;
}

const CAP = 700;
const round = (n: number) => Math.round(n * 10) / 10;

/** Capitals only, accents dropped, and nothing the type doesn't have. */
export function settable(text: string): string {
  const plain = text.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
  return [...plain].filter((c) => c in GLYPHS).join('').replace(/\s+/g, ' ').trim();
}

/** Moves an outline: every number in it, two by two. */
function place(path: string, k: number, dx: number, dy: number): string {
  let i = 0;
  return path.replace(/-?\d+/g, (n) => String(round(Number(n) * k + (i++ % 2 === 0 ? dx : dy))));
}

export interface TypeLine {
  d: string;
  width: number;
  /** The capitals' height: the line runs from y to y + height (a comma hangs a little lower). */
  height: number;
}

/**
 * A line of type from ink edge to ink edge: as wide as `width`, unless that makes it taller than
 * `maxHeight`.
 */
export function setLine(text: string, width: number, { x = 0, y = 0, maxHeight = Infinity } = {}): TypeLine {
  const letters = [...settable(text)];
  if (letters.length === 0) return { d: '', width: 0, height: 0 };
  const pens: number[] = [];
  let pen = -GLYPHS[letters[0]!]![1];
  letters.forEach((c, i) => {
    if (i > 0) pen += (KERNING[letters[i - 1]! + c] ?? 0);
    pens.push(pen);
    pen += GLYPHS[c]![0];
  });
  const ink = pens[pens.length - 1]! + GLYPHS[letters[letters.length - 1]!]![2];
  const k = Math.min(width / ink, maxHeight / CAP);
  const base = y + CAP * k;
  return { d: letters.map((c, i) => place(GLYPHS[c]![3], k, x + pens[i]! * k, base)).join(''), width: ink * k, height: CAP * k };
}

export const rect = (x: number, y: number, w: number, h: number) => `M${round(x)} ${round(y)}h${round(w)}v${round(h)}h${round(-w)}Z`;

/** A portrait as ink, row by row: 0 none, 255 full (GET /v1/mlbb/portraits/:id/print). */
export interface InkGrid {
  size: number;
  ink: Uint8Array;
  /** The portrait's colours, colorSize × colorSize points of red, green, blue (to tint the dots). */
  color?: Uint8Array;
  colorSize?: number;
}

const SIZES = 10;

/**
 * The portrait as a halftone: staggered rows of dots, bigger where it's lighter, fading out from
 * `fadeFrom` of the way down (and in over the first `fadeIn`, and at the
 * sides over `fadeSides`). `negative`: ink where it's dark, for a light page. `crumble` lets the right side fall apart. Dots come in ten sizes, one
 * shape each, so thousands of them draw fast. `loose` are the crumbled ones, to move on their own.
 *
 * The same grid (by identity) and options give back the same object from a small cache, so a print
 * drawn again (a tab switch, a recap page turned back) costs nothing and memos downstream hold.
 */
export function halftone(grid: InkGrid, options: HalftoneOptions): Halftone {
  const o = options;
  const key = `${gridId(grid)}|${o.x}|${o.y}|${o.size}|${o.ink}|${o.fadeFrom}|${o.fadeIn}|${o.fadeSides}|${o.negative}|${o.crumble}|${o.cell}|${o.tint}`;
  const hit = cache.get(key);
  if (hit) {
    // The most recently used goes to the back.
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const made = draw(grid, options);
  cache.set(key, made);
  if (cache.size > CACHED) cache.delete(cache.keys().next().value!);
  return made;
}

export interface HalftoneOptions {
  x: number;
  y: number;
  size: number;
  ink: string;
  fadeFrom?: number;
  fadeIn?: number;
  fadeSides?: number;
  negative?: boolean;
  crumble?: boolean;
  /** Dot spacing in the drawing's units; by default one dot per grid point, but never under MIN_CELL. */
  cell?: number;
  tint?: number;
}

export interface Halftone {
  still: Shape[];
  loose: Shape[];
}

/** Prints kept, the most recently drawn last. */
const CACHED = 24;
const cache = new Map<string, Halftone>();
/** Grids by identity (a grid is never changed once made). */
const gridIds = new WeakMap<InkGrid, number>();
let nextGridId = 1;
const gridId = (grid: InkGrid): number => {
  let id = gridIds.get(grid);
  if (id === undefined) gridIds.set(grid, (id = nextGridId++));
  return id;
};

/**
 * The default spacing never goes under 4 units: neighbouring dots (the staggered rows sit 0.86 of a
 * spacing apart) stay at least ~3.5 px apart on a screen print, so a print under ~275 px draws fewer
 * dots instead of one per grid point. A `cell` asked for is kept as it is.
 */
const MIN_CELL = 4;

function draw(
  grid: InkGrid,
  { x, y, size, ink, fadeFrom = 0.6, fadeIn = 0, fadeSides = 0, negative = false, crumble = false, cell: spacing, tint = 0 }: HalftoneOptions,
): Halftone {
  // One dot per grid point, or (`cell`, or a small print) another spacing, blending between the points.
  const perPoint = (size / grid.size) * 1.08;
  const cell = spacing ?? Math.max(perPoint, MIN_CELL);
  const fine = cell !== perPoint;
  const at = (gx: number, gy: number) => grid.ink[Math.min(grid.size - 1, gy) * grid.size + Math.min(grid.size - 1, gx)]! / 255;
  const blend = (fx: number, fy: number) => {
    const gx = Math.max(0, fx * grid.size - 0.5);
    const gy = Math.max(0, fy * grid.size - 0.5);
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const tx = gx - x0;
    const ty = gy - y0;
    return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
  };
  const still: string[] = Array.from({ length: SIZES }, () => '');
  const loose: string[] = Array.from({ length: SIZES }, () => '');
  // Tinted (user request 2026-12-17): each dot takes `tint` of the portrait's colour under it, in
  // steps of 16 per channel, so dots of one size and colour still draw as one shape.
  const colored = new Map<string, string>();
  const base = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16));
  const tinting = tint > 0 && !!grid.color && !!grid.colorSize && /^#[0-9a-f]{6}$/i.test(ink);
  const hue = (fx: number, fy: number): string => {
    const n = grid.colorSize!;
    const gx = Math.max(0, Math.min(n - 1.001, fx * n - 0.5));
    const gy = Math.max(0, Math.min(n - 1.001, fy * n - 0.5));
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const tx = gx - x0;
    const ty = gy - y0;
    const c = (xx: number, yy: number, k: number) => grid.color![(Math.min(n - 1, yy) * n + Math.min(n - 1, xx)) * 3 + k]!;
    return '#' + [0, 1, 2]
      .map((k) => {
        const v = (c(x0, y0, k) * (1 - tx) + c(x0 + 1, y0, k) * tx) * (1 - ty) + (c(x0, y0 + 1, k) * (1 - tx) + c(x0 + 1, y0 + 1, k) * tx) * ty;
        const mixed = Math.round((base[k]! * (1 - tint) + v * tint) / 16) * 16;
        return Math.min(255, mixed).toString(16).padStart(2, '0');
      })
      .join('');
  };
  const biggest = cell * 1.12;
  // The same scatter every time it's drawn.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  for (let row = 0; row * cell * 0.705 < size; row++) {
    for (let col = 0; col * cell < size; col++) {
      const px = (col + (row % 2 ? 0.5 : 0)) * cell;
      const py = row * cell * 0.705;
      const gx = Math.min(grid.size - 1, Math.floor((px / size) * grid.size));
      const gy = Math.min(grid.size - 1, Math.floor((py / size) * grid.size));
      const down = py / size;
      const side = Math.min(px / size, 1 - px / size);
      const fade = (down > fadeFrom ? (1 - down) / (1 - fadeFrom) : down < fadeIn ? down / fadeIn : 1) * (side < fadeSides ? Math.max(0, side) / fadeSides : 1);
      const light = fine ? blend(px / size, py / size) : grid.ink[gy * grid.size + gx]! / 255;
      let dot = biggest * Math.pow((negative ? 1 - light : light) * fade, 0.8);
      let dx = 0;
      let dy = 0;
      if (crumble) {
        const q = Math.max(0, (px / size - 0.42) / 0.58) ** 2;
        if (random() < q * 0.55) continue;
        dx = q * random() * size * 0.32;
        dy = (random() - 0.75) * q * size * 0.5;
        dot *= 1 - q * 0.35;
      }
      const level = Math.ceil((dot / biggest) * SIZES) - 1;
      if (level < 0 || dot < size * 0.0016) continue;
      // A hair of a line with round ends is a dot.
      const d = `M${round(x + px + dx)} ${round(y + py + dy)}h.01`;
      if (tinting && dx <= cell) {
        const key = `${level}${hue(px / size, py / size)}`;
        colored.set(key, (colored.get(key) ?? '') + d);
      } else if (dx > cell) loose[level] += d;
      else still[level] += d;
    }
  }
  const shapes = (list: string[]): Shape[] =>
    list.flatMap((d, i) => (d ? [{ d, ink, width: round(((i + 0.6) / SIZES) * biggest) }] : []));
  const tinted: Shape[] = [...colored].map(([key, d]) => {
    const level = Number(key.slice(0, key.indexOf('#')));
    return { d, ink: key.slice(key.indexOf('#')), width: round(((level + 0.6) / SIZES) * biggest) };
  });
  return { still: [...shapes(still), ...tinted], loose: shapes(loose) };
}

/** The shapes as a standalone SVG picture (the web turns it into a PNG). */
export function toSvg(width: number, height: number, shapes: Shape[]): string {
  const body = shapes
    .map((s) => (s.width ? `<path d="${s.d}" stroke="${s.ink}" stroke-width="${s.width}" stroke-linecap="round" fill="none"/>` : `<path d="${s.d}" fill="${s.ink}"/>`))
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${INK.sheet}"/>${body}</svg>`;
}
