// Exports borders for the app, from borders.json (which title wears which theme, variant and hue):
//   node render.mjs all | <id> [<id>...]
// For each border, into apps/mobile/public/borders/ (deployed with the website, loaded by the app):
//   <id>.webp        the animated border, transparent centre
//   <id>.png         its still, for small faces and Reduce Motion
//   <id>-inner.webp  the circle behind initials (players without a photo), animated
//   <id>-inner.png   its still
// With --preview also out/<id>-preview.mp4 (over a face, then over initials) to judge on a phone.
import { chromium } from 'playwright';
import ffmpeg from 'ffmpeg-static';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readFileSync, readdirSync, statSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// Small enough for phones (about 0.7 MB a border): the box at 320 px (faces are drawn at up to ~200 px,
// and fire is soft), 16 frames a second.
const SIZE = 320;
const FPS = 16;
const BOX = 1.36;
const all = JSON.parse(readFileSync(join(here, 'borders.json'), 'utf8'));
const preview = process.argv.includes('--preview');
const asked = process.argv.slice(2).filter((a) => !a.startsWith('--'));
// The sculpted ones have their own way out: sculpted/export.mjs.
const list = all.filter((b) => b.theme !== 'sculpted' && (asked[0] === 'all' || asked.includes(b.id)));
if (list.length === 0) throw new Error('Which border? "all" or ids from borders.json');
const dest = join(here, '..', '..', 'apps', 'mobile', 'public', 'borders');
mkdirSync(dest, { recursive: true });
mkdirSync(join(here, 'out'), { recursive: true });

const run = (args) => execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
const pad = (i) => String(i).padStart(4, '0');
const browser = await chromium.launch();
for (const b of list) {
  const work = join(here, 'out', `_${b.id}`);
  rmSync(work, { recursive: true, force: true });
  for (const d of ['border', 'inner', 'show']) mkdirSync(join(work, d), { recursive: true });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(`${b.id}: page error: ${e.message}`));
  const query = `?render=1&theme=${b.theme}&size=${SIZE}${b.variant ? `&variant=${b.variant}` : ''}${b.hue ? `&hue=${b.hue}` : ''}`;
  await page.goto(pathToFileURL(join(here, 'studio.html')).href + query);
  await page.waitForFunction(() => window.themeInfo);
  const info = await page.evaluate(() => window.themeInfo);
  const n = info.seconds * FPS;
  const save = (file, dataUrl) => writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
  const frame = (i, what, size) => page.evaluate(([i, n, what, size]) => window.renderFrame(i, n, what, size), [i, n, what, size]);
  for (let i = 0; i < n; i++) {
    save(join(work, 'border', `f${pad(i)}.png`), await frame(i, 'border'));
    if (info.inner) save(join(work, 'inner', `f${pad(i)}.png`), await frame(i, 'inner'));
    if (preview) {
      // The preview: the first half over a face, the second over initials.
      save(join(work, 'show', `f${pad(i)}.png`), await frame(i, 'face', 540));
      save(join(work, 'show', `f${pad(i + n)}.png`), await frame(i, info.inner ? 'initials' : 'face', 540));
    }
  }
  await page.close();
  const still = Math.round(n * 0.13);
  // Animated WebP through sharp (libwebp's own animation encoder: frames share what doesn't change, and
  // the see-through part is squeezed too), about 40% smaller than ffmpeg's for the same look.
  const animate = async (dir, file, each) => {
    const files = readdirSync(dir).sort().map((f) => join(dir, f));
    const frames = each ? await Promise.all(files.map((f) => each(sharp(f)).png().toBuffer())) : files;
    await sharp(frames, { join: { animated: true } })
      .webp({ quality: 45, alphaQuality: 50, effort: 6, minSize: true, loop: 0, delay: Math.round(1000 / FPS) })
      .toFile(file);
  };
  await animate(join(work, 'border'), join(dest, `${b.id}.webp`));
  copyFileSync(join(work, 'border', `f${pad(still)}.png`), join(dest, `${b.id}.png`));
  if (info.inner) {
    // Only the face's circle, as a square the app lays under the initials.
    const side = Math.round(SIZE / BOX);
    const off = Math.round((SIZE - side) / 2);
    const face = (img) => img.extract({ left: off, top: off, width: side, height: side }).resize(224, 224);
    await animate(join(work, 'inner'), join(dest, `${b.id}-inner.webp`), face);
    await face(sharp(join(work, 'inner', `f${pad(still)}.png`))).png().toFile(join(dest, `${b.id}-inner.png`));
  }
  if (preview) run(['-framerate', String(FPS), '-i', join(work, 'show', 'f%04d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', join(here, 'out', `${b.id}-preview.mp4`)]);
  if (!process.env.KEEP) rmSync(work, { recursive: true, force: true });
  const kb = (f) => `${(statSync(join(dest, f)).size / 1024).toFixed(0)} KB`;
  console.log(`${b.id}: ${kb(`${b.id}.webp`)} moving, ${kb(`${b.id}.png`)} still${info.inner ? `, inner ${kb(`${b.id}-inner.webp`)}` : ''}`);
}
await browser.close();
