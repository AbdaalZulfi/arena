// One frame, fast, for working on a design.
//   node still.mjs <theme> [t=0.13] [face|initials] [variant] [hue]
// → out/<theme>[-variant][-hueN]-<face|initials>.png
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [theme = 'phoenix', t = '0.13', what = 'face', variant = '', hue = ''] = process.argv.slice(2);
mkdirSync(join(here, 'out'), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('page error:', e.message));
page.on('console', (m) => m.type() === 'error' && console.error('console error:', m.text()));
const query = `?render=1&theme=${theme}&size=512${variant ? `&variant=${variant}` : ''}${hue ? `&hue=${hue}` : ''}`;
await page.goto(pathToFileURL(join(here, 'studio.html')).href + query);
await page.waitForFunction(() => window.themeInfo);
const png = await page.evaluate(([t, what]) => window.renderFrame(Math.round(t * 1000), 1000, what, 720), [Number(t), what]);
const out = join(here, 'out', `${theme}${variant ? `-${variant}` : ''}${hue ? `-hue${hue}` : ''}-${what}.png`);
writeFileSync(out, Buffer.from(png.split(',')[1], 'base64'));
await browser.close();
console.log(out);
