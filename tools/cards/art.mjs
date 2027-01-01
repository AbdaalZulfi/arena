// node tools/cards/art.mjs <folder>: puts the power cards' pictures in the app and writes core/cards/art.ts.
// The folder holds, for every card in seed/mlbb/cards.csv, <key>-rare.webp, <key>-legendary.webp,
// <key>-light.webp and <key>-taken.webp, and sparks.json ({ key: [[x, y], ...] }, parts of the picture).
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const from = resolve(process.argv[2] ?? '.'), root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const app = join(root, 'apps', 'mobile'), out = join(app, 'assets', 'cards'), LOOKS = ['rare', 'legendary', 'light', 'taken'];
const keys = readFileSync(join(root, 'seed', 'mlbb', 'cards.csv'), 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((line) => line.split(',')[0]);
const sparks = JSON.parse(readFileSync(join(from, 'sparks.json'), 'utf8'));

const missing = keys.flatMap((key) => [...LOOKS.map((look) => `${key}-${look}.webp`).filter((name) => !existsSync(join(from, name))), ...(sparks[key]?.length ? [] : [`sparks of ${key}`])]);
if (missing.length) { console.error('Missing: ' + missing.join(', ')); process.exit(1); }

mkdirSync(out, { recursive: true });
const wanted = new Set(keys.flatMap((key) => LOOKS.map((look) => `${key}-${look}.webp`)));
for (const name of readdirSync(out)) if (/-(rare|legendary|light|taken)\.webp$/.test(name) && !wanted.has(name)) rmSync(join(out, name));
let bytes = 0;
for (const name of wanted) { copyFileSync(join(from, name), join(out, name)); bytes += statSync(join(out, name)).size; }

const line = (key) => `  ${key}: { ${LOOKS.map((look) => `${look}: require('@/assets/cards/${key}-${look}.webp') as number`).join(', ')}, sparks: [${sparks[key].map(([x, y]) => `[${+x.toFixed(3)}, ${+y.toFixed(3)}]`).join(', ')}] },`;
writeFileSync(join(app, 'src', 'core', 'cards', 'art.ts'), `// Written by tools/cards/art.mjs. Do not edit: change a picture and run it again.
/**
 * A card's pictures (PLAN.md 3.9): the rare copy, the legendary one, the light that swells over the legendary,
 * and the rare one drained, for a card somebody else holds. sparks: where the legendary's sparks twinkle, as
 * parts of the picture.
 */
export interface CardArt { rare: number; legendary: number; light: number; taken: number; sparks: [number, number][] }
export const CARD_ART: Record<string, CardArt | undefined> = {
${keys.map(line).join('\n')}
};
`);
console.log(`${keys.length} cards, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
