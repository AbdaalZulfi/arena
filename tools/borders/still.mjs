// One frame over a face, fast, for working on a design: node still.mjs phoenix [t] [file]
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [theme = 'phoenix', t = '0.13', inner = '0', file] = process.argv.slice(2);
mkdirSync(join(here, 'out'), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(pathToFileURL(join(here, 'studio.html')).href + `?render=1&theme=${theme}&size=512`);
const png = await page.evaluate(([t, inner]) => window.renderFrame(Math.round(t * 1000), 1000, true, 720, inner), [Number(t), inner === '1']);

const out = file ?? join(here, 'out', `${theme}-still${inner === '1' ? '-initials' : ''}.png`);
writeFileSync(out, Buffer.from(png.split(',')[1], 'base64'));
await browser.close();
console.log(out);
