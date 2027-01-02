// Every border in borders.json on one picture (out/sheet.png), to compare them: node sheet.mjs [face|initials]
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const what = process.argv[2] || 'face';
const all = JSON.parse(readFileSync(join(here, 'borders.json'), 'utf8')).filter((b) => b.theme !== 'sculpted');
mkdirSync(join(here, 'out'), { recursive: true });
const browser = await chromium.launch();
const tiles = [];
for (const b of all) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(`${b.id}: ${e.message}`));
  const query = `?render=1&theme=${b.theme}&size=512${b.variant ? `&variant=${b.variant}` : ''}${b.hue ? `&hue=${b.hue}` : ''}`;
  try {
    await page.goto(pathToFileURL(join(here, 'studio.html')).href + query);
    await page.waitForFunction(() => window.themeInfo, null, { timeout: 8000 });
    tiles.push({ ...b, png: await page.evaluate((what) => window.renderFrame(130, 1000, what, 300), what) });
  } catch {
    console.error(`${b.id}: theme "${b.theme}" isn't there yet`);
  }
  await page.close();
}
const page = await browser.newPage();
const png = await page.evaluate(async (tiles) => {
  const cols = 5;
  const W = 300, H = 350;
  const cv = document.createElement('canvas');
  cv.width = cols * W;
  cv.height = Math.ceil(tiles.length / cols) * H;
  const g = cv.getContext('2d');
  g.fillStyle = '#111827';
  g.fillRect(0, 0, cv.width, cv.height);
  g.textAlign = 'center';
  for (const [i, t] of tiles.entries()) {
    const img = new Image();
    img.src = t.png;
    await img.decode();
    const x = (i % cols) * W, y = Math.floor(i / cols) * H;
    g.drawImage(img, x, y);
    g.fillStyle = '#F9FAFB';
    g.font = '700 17px system-ui, sans-serif';
    g.fillText(t.title, x + W / 2, y + 314);
    g.fillStyle = '#9CA3AF';
    g.font = '13px system-ui, sans-serif';
    g.fillText(t.id, x + W / 2, y + 334);
  }
  return cv.toDataURL('image/png');
}, tiles);
writeFileSync(join(here, 'out', `sheet-${what}.png`), Buffer.from(png.split(',')[1], 'base64'));
await browser.close();
console.log(join(here, 'out', `sheet-${what}.png`));
