import { BEBAS_EM, BEBAS_GLYPHS, BEBAS_KERN } from '@/src/core/cards/bebasGlyphs';

/**
 * A line in the poster face (Bebas Neue's capitals) as one SVG path: `size` is the font size, `x` and `y`
 * where the baseline starts, `anchor` how the line sits on `x`. The letters are placed by us from the
 * font's own widths and pairs, so no phone's text engine has a say (owner report 2026-12-27: card names
 * came out in chunks with wide gaps on his phone, each chunk with its own slice of the foil). One path, so
 * a gradient fills the whole name as one shape. A character the font lacks leaves a space.
 */
export function outline(text: string, size: number, opts: { x?: number; y?: number; letterSpacing?: number; anchor?: 'start' | 'middle' } = {}): { d: string; width: number } {
  const s = size / BEBAS_EM;
  const spacing = opts.letterSpacing ?? 0;
  const placed: [path: string, at: number][] = [];
  let pen = 0;
  let before = '';
  for (const ch of text.toUpperCase()) {
    const glyph = BEBAS_GLYPHS[ch] ?? BEBAS_GLYPHS[' '];
    if (!glyph) continue;
    if (before) pen += (BEBAS_KERN[before + ch] ?? 0) * s;
    placed.push([BEBAS_GLYPHS[ch] ? glyph[1] : '', pen]);
    pen += glyph[0] * s + spacing;
    before = ch;
  }
  const width = Math.max(0, pen - (placed.length ? spacing : 0));
  const left = (opts.x ?? 0) - (opts.anchor === 'middle' ? width / 2 : 0);
  const top = opts.y ?? 0;
  let d = '';
  for (const [path, at] of placed) d += move(path, s, left + at, top);
  return { d, width };
}

const num = (n: number) => String(Math.round(n * 100) / 100);

/** A glyph's path scaled and moved: its numbers come in x, y pairs after each command letter. */
function move(path: string, scale: number, dx: number, dy: number): string {
  let out = '';
  let isX = true;
  let first = true;
  for (const m of path.matchAll(/[MLQCZ]|-?\d+/g)) {
    const t = m[0];
    if (t >= 'A') {
      out += t;
      isX = true;
      first = true;
      continue;
    }
    out += (first ? '' : ' ') + num(Number(t) * scale + (isX ? dx : dy));
    isX = !isX;
    first = false;
  }
  return out;
}
