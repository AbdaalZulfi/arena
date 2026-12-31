// Bakes the Lucky Lives dice into app files: draws every surface and renders every sound in a headless
// Chrome (draw.js, atlas.js), and writes them to apps/mobile/assets/dice/. Run it after changing those:
//   node bake.mjs                    every file
//   node bake.mjs faces.jpg ring.jpg only these (the sounds come out a sample or two different each time, so
//                                    name the pictures you changed and leave the sounds be)
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), out = join(here, '..', '..', 'apps', 'mobile', 'assets', 'dice');

// Any Chrome will do: one named in CHROME_PATH, the one Playwright keeps for the border studio, or an installed one.
function chrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const kept = join(process.env.LOCALAPPDATA ?? join(process.env.HOME ?? '', '.cache'), 'ms-playwright');
  if (existsSync(kept)) for (const dir of readdirSync(kept).filter((d) => d.startsWith('chromium')).sort().reverse()) for (const sub of readdirSync(join(kept, dir))) for (const exe of ['chrome-headless-shell.exe', 'chrome-headless-shell', 'chrome.exe', 'chrome']) if (existsSync(join(kept, dir, sub, exe))) return join(kept, dir, sub, exe);
  for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']) if (existsSync(p)) return p;
  throw new Error('No Chrome found. Set CHROME_PATH to one.');
}

// Open the page in a headless Chrome and ask it, over Chrome's own debugging socket, for what it baked.
const profile = mkdtempSync(join(tmpdir(), 'arena-dice-'));
const browser = spawn(chrome(), ['--headless', '--disable-gpu', '--allow-file-access-from-files', '--remote-debugging-port=0', '--user-data-dir=' + profile, pathToFileURL(join(here, 'bake.html')).href], { stdio: ['ignore', 'ignore', 'pipe'] });
try {
  const port = await new Promise((resolve, reject) => {
    let said = '';
    browser.stderr.on('data', (d) => { said += d; const m = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(said); if (m) resolve(m[1]); });
    browser.on('exit', () => reject(new Error('Chrome closed before it was ready: ' + said.slice(-400))));
    setTimeout(() => reject(new Error('Chrome did not start in 20 s')), 20000);
  });
  let page;
  for (let n = 0; n < 50 && !page; n++) {
    page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page' && t.url.endsWith('bake.html'));
    if (!page) await new Promise((r) => setTimeout(r, 200));
  }
  if (!page) throw new Error('The bake page never opened');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('Could not reach the page')); });
  const answer = await new Promise((resolve, reject) => {
    socket.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) resolve(m); };
    socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: 'new Promise((go) => { const wait = setInterval(() => { if (window.bakeDice && document.readyState === \'complete\') { clearInterval(wait); go(); } }, 50); }).then(() => bakeDice()).then(JSON.stringify)', awaitPromise: true, returnByValue: true } }));
    setTimeout(() => reject(new Error('The bake took longer than 2 minutes')), 120000);
  });
  if (answer.error || answer.result.exceptionDetails) throw new Error('The bake failed: ' + JSON.stringify(answer.error ?? answer.result.exceptionDetails).slice(0, 600));
  const files = JSON.parse(answer.result.result.value);
  mkdirSync(out, { recursive: true });
  let total = 0;
  const only = process.argv.slice(2);
  for (const name of only) if (!(name in files)) throw new Error('Nothing is baked by the name ' + name);
  for (const [name, base64] of Object.entries(files).filter(([name]) => !only.length || only.includes(name))) { const bytes = Buffer.from(base64, 'base64'); writeFileSync(join(out, name), bytes); total += bytes.length; }
  console.log('Baked', only.length || Object.keys(files).length, 'files,', Math.round(total / 1024), 'KB, into', out);
  socket.close();
} finally {
  browser.kill();
  await new Promise((r) => setTimeout(r, 500));
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold a file; the temp folder is the system's to clear */ }
}
