import { BEBAS_EM, BEBAS_GLYPHS, BEBAS_KERN } from '@/src/core/cards/bebasGlyphs';

/**
 * What a die on a table carries when it isn't one of the Lucky Lives marks: an icon in a colour, or a word.
 * These aren't baked into the dice's faces (which roles and whose names is only known here), so each is a
 * small patch of a sheet laid on a blank face: the icon sheet or the letter sheet, both made by
 * tools/dice/atlas.js, whose layout this file repeats.
 */
export type FaceArt = { icon: string; colour: string } | { word: string; colour?: string };

/** The icon sheet's cells in order: the app's role icons by name (src/ui/roleIcons.ts). */
const ICONS = ['swords', 'shield', 'slice', 'wand-sparkles', 'crosshair', 'heart-plus', 'circle-dot'];
const ICON = { cols: 4, rows: 2 };
/** The letter sheet's cells in order, each letter 128 pixels to the em in a 112 × 120 cell with 14 around it for its glow. */
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const LETTER = { em: 128, pad: 14, w: 112, h: 120, cols: 6, rows: 6, cap: 0.7 };
/** A word's light when nothing else is said: the pale white of the Arena swords, so nobody has a colour of their own. */
export const PALE_LIGHT = '#cfe0ff';

/**
 * One patch: where on the face it lies (the face runs from -0.5 to 0.5 both ways, y up) and which part of
 * which sheet it shows (0 to 1, v up, as the graphics chip counts).
 */
export interface Patch { sheet: 0 | 1; x0: number; y0: number; x1: number; y1: number; u0: number; v0: number; u1: number; v1: number }

const hasIcon = (name: string): boolean => ICONS.includes(name);

/** The colour a face's mark glows in. */
export function lightOf(art: FaceArt): string {
  return art.colour ?? PALE_LIGHT;
}

/**
 * The patches that draw one face. An icon the sheet lacks is the last one, a plain ringed dot, as in the app's
 * lists. `fit`: how much of the face's width a word may take.
 */
export function patchesOf(art: FaceArt, fit = 0.781): Patch[] {
  if ('icon' in art) {
    const i = hasIcon(art.icon) ? ICONS.indexOf(art.icon) : ICONS.length - 1, col = i % ICON.cols, row = Math.floor(i / ICON.cols);
    return [{ sheet: 0, x0: -0.5, y0: -0.5, x1: 0.5, y1: 0.5, u0: col / ICON.cols, u1: (col + 1) / ICON.cols, v1: 1 - row / ICON.rows, v0: 1 - (row + 1) / ICON.rows }];
  }
  // A word: its letters set from the font's own widths and pairs, as the cards' names are (outline.ts), as
  // large as fits across the face. A character the sheet lacks leaves a space.
  const text = art.word.toUpperCase(), em1 = (units: number): number => units / BEBAS_EM;
  const pens: [cell: number, at: number][] = [];
  let pen = 0, before = '';
  for (const ch of text) {
    const glyph = BEBAS_GLYPHS[ch] ?? BEBAS_GLYPHS[' '];
    if (!glyph) continue;
    if (before) pen += em1(BEBAS_KERN[before + ch] ?? 0);
    const cell = LETTERS.indexOf(ch);
    if (cell >= 0) pens.push([cell, pen]);
    pen += em1(glyph[0]);
    before = ch;
  }
  if (pen <= 0) return [];
  // The em as a share of the face: never taller than about a third of it, never wider than four fifths.
  const em = Math.min(0.322, fit / pen), left = (-pen * em) / 2, base = -0.35 * em, k = em / LETTER.em;
  return pens.map(([cell, at]) => {
    const col = cell % LETTER.cols, row = Math.floor(cell / LETTER.cols), x0 = left + at * em - LETTER.pad * k, y1 = base + (LETTER.pad + LETTER.cap * LETTER.em) * k;
    return { sheet: 1 as const, x0, x1: x0 + LETTER.w * k, y1, y0: y1 - LETTER.h * k, u0: col / LETTER.cols, u1: (col + 1) / LETTER.cols, v1: 1 - row / LETTER.rows, v0: 1 - (row + 1) / LETTER.rows };
  });
}
