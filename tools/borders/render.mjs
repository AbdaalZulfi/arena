// Renders a border theme frame by frame in headless Chrome and exports it:
//   out/<theme>/<theme>.webp          the animated border, transparent (what the server serves)
//   out/<theme>/<theme>-initials.webp the same with the circle behind the initials painted (no photo)
//   out/<theme>/<theme>.png           a still frame for small faces (rows don't move)
//   out/<theme>/<theme>-preview.mp4   the border over a face, for judging on a phone
//   out/<theme>/<theme>-preview.webp  the same as an animated picture
// Usage: node render.mjs phoenix [size]
import { chromium } from 'playwright';
import ffmpeg from 'ffmpeg-static';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, copyFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const theme = process.argv[2] || 'phoenix';
const size = Number(process.argv[3] || 512);
const out = join(here, 'out', theme);
const frames = join(out, 'frames');
const preview = join(out, 'preview');
const inner = join(out, 'inner');
const previewInner = join(out, 'preview-inner');
rmSync(out, { recursive: true, force: true });
for (const d of [frames, preview, inner, previewInner]) mkdirSync(d, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(pathToFileURL(join(here, 'studio.html')).href + `?render=1&theme=${theme}&size=${size}`);
const info = await page.evaluate(() => window.themeInfo);
const n = info.seconds * info.fps;
console.log(`${theme}: ${n} frames at ${size}px, ${info.fps} fps`);
const save = (file, dataUrl) => writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
for (let i = 0; i < n; i++) {
  save(join(frames, `f${String(i).padStart(4, '0')}.png`), await page.evaluate(([i, n]) => window.renderFrame(i, n, false), [i, n]));
  save(join(preview, `f${String(i).padStart(4, '0')}.png`), await page.evaluate(([i, n]) => window.renderFrame(i, n, true, 720), [i, n]));
  save(join(inner, `f${String(i).padStart(4, '0')}.png`), await page.evaluate(([i, n]) => window.renderFrame(i, n, false, undefined, true), [i, n]));
  save(join(previewInner, `f${String(i).padStart(4, '0')}.png`), await page.evaluate(([i, n]) => window.renderFrame(i, n, true, 720, true), [i, n]));
}
await browser.close();

const run = (args) => execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
const webp = join(out, `${theme}.webp`);
run(['-framerate', String(info.fps), '-i', join(frames, 'f%04d.png'), '-c:v', 'libwebp_anim', '-lossless', '0', '-quality', '72', '-compression_level', '6', '-loop', '0', '-pix_fmt', 'yuva420p', webp]);
run(['-framerate', String(info.fps), '-i', join(inner, 'f%04d.png'), '-c:v', 'libwebp_anim', '-lossless', '0', '-quality', '72', '-compression_level', '6', '-loop', '0', '-pix_fmt', 'yuva420p', join(out, `${theme}-initials.webp`)]);
copyFileSync(join(frames, `f${String(Math.round(n * 0.13)).padStart(4, '0')}.png`), join(out, `${theme}.png`));
// The preview plays the loop three times, so a phone shows it isn't jumping.
run(['-stream_loop', '2', '-framerate', String(info.fps), '-i', join(preview, 'f%04d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', join(out, `${theme}-preview.mp4`)]);
run(['-stream_loop', '2', '-framerate', String(info.fps), '-i', join(previewInner, 'f%04d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', join(out, `${theme}-initials-preview.mp4`)]);
run(['-framerate', String(info.fps), '-i', join(preview, 'f%04d.png'), '-vf', 'scale=480:-1', '-c:v', 'libwebp_anim', '-quality', '80', '-loop', '0', join(out, `${theme}-preview.webp`)]);
for (const f of [`${theme}.webp`, `${theme}-initials.webp`, `${theme}.png`, `${theme}-preview.mp4`, `${theme}-initials-preview.mp4`, `${theme}-preview.webp`]) {
  console.log(`${f}: ${(statSync(join(out, f)).size / 1024).toFixed(0)} KB`);
}
