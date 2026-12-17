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
}

const SIZES = 10;

/**
 * The portrait as a halftone: staggered rows of dots, bigger where it's lighter, fading out from
 * `fadeFrom` of the way down (and in over the first `fadeIn`, and at the
 * sides over `fadeSides`). `negative`: ink where it's dark, for a light page. `crumble` lets the right side fall apart. Dots come in ten sizes, one
 * shape each, so thousands of them draw fast. `loose` are the crumbled ones, to move on their own.
 */
export function halftone(
  grid: InkGrid,
  { x, y, size, ink, fadeFrom = 0.6, fadeIn = 0, fadeSides = 0, negative = false, crumble = false }: { x: number; y: number; size: number; ink: string; fadeFrom?: number; fadeIn?: number; fadeSides?: number; negative?: boolean; crumble?: boolean },
): { still: Shape[]; loose: Shape[] } {
  const cell = (size / grid.size) * 1.08;
  const still: string[] = Array.from({ length: SIZES }, () => '');
  const loose: string[] = Array.from({ length: SIZES }, () => '');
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
      const light = grid.ink[gy * grid.size + gx]! / 255;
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
      if (dx > cell) loose[level] += d;
      else still[level] += d;
    }
  }
  const shapes = (list: string[]): Shape[] =>
    list.flatMap((d, i) => (d ? [{ d, ink, width: round(((i + 0.6) / SIZES) * biggest) }] : []));
  return { still: shapes(still), loose: shapes(loose) };
}

/** The shapes as a standalone SVG picture (the web turns it into a PNG). */
export function toSvg(width: number, height: number, shapes: Shape[]): string {
  const body = shapes
    .map((s) => (s.width ? `<path d="${s.d}" stroke="${s.ink}" stroke-width="${s.width}" stroke-linecap="round" fill="none"/>` : `<path d="${s.d}" fill="${s.ink}"/>`))
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${INK.sheet}"/>${body}</svg>`;
}
