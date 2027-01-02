// The sculpted borders (the seven sins): Blender renders the loop, fx.html adds what moves over it, this writes the
// app's files. Needs Blender and Chrome only, nothing to install.
//   1. blender -b -P sins.py -- <frames dir> 400 64 wrath greed envy pride lust gluttony original   (GPU, ~1 s a frame)
//   2. node export.mjs <frames dir> [names...]
// Writes sin-<name>.webp, .png, -inner.webp and -inner.png into apps/mobile/public/borders. Bump BORDERS_VERSION in
// Face.tsx after it, or phones keep the old ones.
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dest = join(here, '..', '..', '..', 'apps', 'mobile', 'public', 'borders');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const [frames, ...asked] = process.argv.slice(2);
const names = asked.length ? asked : ['wrath', 'greed', 'envy', 'pride', 'lust', 'gluttony', 'original'];
const N = 64, MS = 62, SIZE = 320, INNER = 224;
const Q = Number(process.env.Q || 0.5), STEPS = Number(process.env.STEPS || 20);

/** Still WebPs → one that loops: an ANMF chunk for each frame, each replacing the one before it. */
function animate(stills, size, ms) {
  const u24 = (n) => Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255]);
  const chunk = (id, body) => { const head = Buffer.alloc(8); head.write(id, 0, 'latin1'); head.writeUInt32LE(body.length, 4); return Buffer.concat([head, body, Buffer.alloc(body.length % 2)]); };
  let see = false;
  const all = stills.map((b) => {
    const keep = [];
    for (let at = 12; at < b.length;) {
      const id = b.toString('latin1', at, at + 4), len = b.readUInt32LE(at + 4), end = at + 8 + len + (len % 2);
      if (id === 'ALPH' || id === 'VP8 ' || id === 'VP8L') keep.push(b.subarray(at, end));
      if (id === 'ALPH' || id === 'VP8L') see = true;
      at = end;
    }
    return chunk('ANMF', Buffer.concat([u24(0), u24(0), u24(size - 1), u24(size - 1), u24(ms), Buffer.from([2]), ...keep]));
  });
  const body = Buffer.concat([chunk('VP8X', Buffer.concat([Buffer.from([see ? 0x12 : 0x02, 0, 0, 0]), u24(size - 1), u24(size - 1)])), chunk('ANIM', Buffer.alloc(6)), ...all]);
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0); riff.writeUInt32LE(body.length + 4, 4); riff.write('WEBP', 8);
  return Buffer.concat([riff, body]);
}

const profile = join(tmpdir(), `arena-borders-${process.pid}`), port = 9000 + (process.pid % 900);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--allow-file-access-from-files', pathToFileURL(join(here, 'fx.html')).href], { stdio: 'ignore' });
try {
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    await new Promise((r) => setTimeout(r, 200));
    try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch { /* not up yet */ }
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  const waiting = new Map();
  let id = 0;
  ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d.result ?? d.error); waiting.delete(d.id); };
  const run = async (expression) => {
    const r = await new Promise((ok) => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 600));
    return r.result.value;
  };
  const bytes = (url) => Buffer.from(url.split(',')[1], 'base64');
  await new Promise((r) => setTimeout(r, 400));
  for (const n of names) {
    const file = join(dest, `sin-${n === 'original' ? 'supreme' : n}`);
    await run(`load('${n}', ${N}, '${pathToFileURL(frames).href}')`);
    const loop = (what, size, steps) => run(`[...Array(${N}).keys()].map((i) => webp(${what}('${n}', i / ${N}, ${size}), ${Q}, ${steps}))`);
    const still = (what, size) => run(`${what}('${n}', ${Math.round(N * 0.13) / N}, ${size}).toDataURL('image/png')`);
    const moving = animate((await loop('border', SIZE, STEPS)).map(bytes), SIZE, MS), inner = animate((await loop('inner', INNER, 0)).map(bytes), INNER, MS);
    writeFileSync(`${file}.webp`, moving);
    writeFileSync(`${file}-inner.webp`, inner);
    writeFileSync(`${file}.png`, bytes(await still('border', SIZE)));
    writeFileSync(`${file}-inner.png`, bytes(await still('inner', INNER)));
    console.log(`${n}: ${(moving.length / 1024).toFixed(0)} KB moving, inner ${(inner.length / 1024).toFixed(0)} KB`);
  }
} finally {
  const gone = new Promise((r) => chrome.once('exit', r));
  chrome.kill();
  await gone;
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows still holds it */ }
}
