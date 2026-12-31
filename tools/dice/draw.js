// What the Lucky Lives dice are made of, drawn on canvases: every face's marks, its wear, the table.
// A plain script (no imports), so bake.html can load it straight from disk. bake.mjs turns it into files.
(() => {
  const NEON = { tube: '#1e9bff', core: '#e3f4ff' }, EMBER = { tube: '#ff4a3d', core: '#ffd9d2' }, WHITE = { tube: '#cfe0ff', core: '#ffffff' };
  // The four marks a face can carry: a skull and a 3 (both worth 3), a 4 and the Arena swords (both worth 4).
  const MARKS = { skull: { digit: null, tier: EMBER }, three: { digit: '3', tier: NEON }, four: { digit: '4', tier: NEON }, swords: { digit: null, tier: WHITE }, blank: { digit: null, tier: WHITE } };
  const SWORD = new Path2D('M0 -46 L3.4 -37 L3.4 18 L-3.4 18 L-3.4 -37 Z M-11 20.5 L11 20.5 M0 23 L0 33 M3 36.5 A3 3 0 1 1 -3 36.5 A3 3 0 1 1 3 36.5');
  const SKULL = new Path2D('M15 22a1 1 0 0 0 1-1v-1a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20v1a1 1 0 0 0 1 1z M10.6 12 A1.6 1.6 0 1 1 7.4 12 A1.6 1.6 0 1 1 10.6 12 M16.6 12 A1.6 1.6 0 1 1 13.4 12 A1.6 1.6 0 1 1 16.6 12 M12 15 L12.9 17 L11.1 17 Z');
  const SPARK = new Path2D('M50 35 L53.5 46.5 L65 50 L53.5 53.5 L50 65 L46.5 53.5 L35 50 L46.5 46.5 Z');
  const inScale = (g, x, y, s, turn, path) => { const w = g.lineWidth; g.save(); g.translate(x, y); g.rotate(turn); g.scale(s, s); g.lineWidth = w / s; g.stroke(path); g.restore(); };
  // One stroke of a face's mark, at whatever width and colour the pen is set to, in a 1024 box.
  const trace = (g, k) => {
    g.lineJoin = g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    if (k === 'blank') return; // a worn face with no mark cut in it: the Play table's dice carry theirs as patches (atlas.js)
    if (k === 'skull') inScale(g, 512 - 12 * 31, 522 - 12.5 * 31, 31, 0, SKULL);
    else if (k === 'swords') { inScale(g, 512 + 33, 512 + 33, 7.8, -Math.PI / 4, SWORD); inScale(g, 512 - 33, 512 + 33, 7.8, Math.PI / 4, SWORD); }
    else { g.font = '400 640px "Bebas Neue"'; g.strokeText(MARKS[k].digit, 512, 737); }
  };
  const spark = (g, blur) => { g.save(); g.translate(512 - 50 * 7.8, 512 - 50 * 7.8); g.scale(7.8, 7.8); g.shadowColor = '#FBBF24'; g.shadowBlur = blur; g.fillStyle = '#FDE68A'; g.fill(SPARK); g.fill(SPARK); g.restore(); };
  const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // A canvas of `size` pixels drawn in 1024 units.
  const sheet = (size, draw) => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.scale(size / 1024, size / 1024); draw(g); return c; };

  function face(k) {
    const r = rng([...k].reduce((n, ch) => n * 31 + ch.charCodeAt(0), 7)), c = MARKS[k].tier;
    // What years of use leave on a face: dust lying in soft patches and in the cuts, specks, hairline
    // scratches, a few gouges, and the border rubbed pale where it meets the bevels. All matte; no bare metal.
    const dust = Array.from({ length: 30 }, () => ({ x: r() * 1024, y: r() * 1024, rad: 70 + r() * 210, a: 0.07 + r() * 0.13 }));
    const specks = Array.from({ length: 1100 }, () => [r() * 1024, r() * 1024, 0.6 + r() * 1.7, 0.06 + r() * 0.24, r() < 0.7]);
    const scratches = Array.from({ length: 74 }, () => { const x = r() * 1024, y = r() * 1024, a = r() * Math.PI, len = 20 + r() * r() * 400; return { x1: x, y1: y, x2: x + Math.cos(a) * len, y2: y + Math.sin(a) * len, w: 0.7 + r() * 1.5, a: 0.1 + r() * 0.25 }; });
    for (let n = 0; n < 5; n++) { const x = 120 + r() * 780, y = 120 + r() * 780, a = r() * Math.PI, len = 90 + r() * 260; scratches.push({ x1: x, y1: y, x2: x + Math.cos(a) * len, y2: y + Math.sin(a) * len, w: 2.4 + r() * 2.2, a: 0.3 + r() * 0.15 }); }
    const rubs = [];
    for (let e = 0; e < 4; e++) for (let n = 0; n < 130; n++) {
      const along = r() * 1024, depth = r() * r() * 90, len = 10 + r() * 60, tilt = (r() - 0.5) * 0.4, across = e % 2 ? 1024 - depth : depth, dx = Math.cos(tilt) * len, dy = Math.sin(tilt) * len, s = { w: 2 + r() * 9, a: 0.08 + r() * 0.3 };
      rubs.push(e < 2 ? { ...s, x1: along, y1: across, x2: along + dx, y2: across + dy } : { ...s, x1: across, y1: along, x2: across + dy, y2: along + dx });
    }
    const corners = [[0, 0], [1024, 0], [0, 1024], [1024, 1024]].map(([x, y]) => ({ x, y, rad: 200 + r() * 70, a: 0.3 + r() * 0.2 }));
    const soft = (g, list, rgb, gain) => { for (const b of list) { const f = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.rad); f.addColorStop(0, 'rgba(' + rgb + ',' + Math.min(1, b.a * gain) + ')'); f.addColorStop(1, 'rgba(' + rgb + ',0)'); g.fillStyle = f; g.fillRect(b.x - b.rad, b.y - b.rad, b.rad * 2, b.rad * 2); } };
    const lines = (g, list, rgb, gain) => { g.lineCap = 'round'; for (const s of list) { g.strokeStyle = 'rgba(' + rgb + ',' + Math.min(1, s.a * gain) + ')'; g.lineWidth = s.w; g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke(); } };
    const pen = (g, colour, width, dx) => { g.save(); g.translate(dx, dx); g.strokeStyle = colour; g.lineWidth = width; trace(g, k); g.restore(); };
    const dash = [14 + r() * 30, 30 + r() * 70, 6 + r() * 16, 20 + r() * 50], dashAt = r() * 200;
    return {
      // The neon lying in the cut: a pale core in a coloured glow, on black.
      glow: sheet(512, (g) => {
        g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024);
        g.strokeStyle = c.tube; g.lineWidth = 19; g.shadowColor = c.tube;
        g.shadowBlur = 15; trace(g, k); g.shadowBlur = 5; trace(g, k);
        g.shadowBlur = 0; g.strokeStyle = c.core; g.lineWidth = 5.5; trace(g, k);
        if (k === 'swords') spark(g, 22); // where the swords meet, the spark of the Arena mark, in its own amber
      }),
      // The same mark, wide and soft, for the light it throws around itself. It is laid on a sheet 1.9
      // times the face, so the glow can spill past the die's edges.
      halo: sheet(256, (g) => {
        g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024);
        g.translate(512, 512); g.scale(1 / 1.9, 1 / 1.9); g.translate(-512, -512);
        g.filter = 'blur(13px)'; g.globalAlpha = 0.9; g.strokeStyle = c.tube; g.lineWidth = 120; trace(g, k);
        g.filter = 'blur(6px)'; g.globalAlpha = 0.8; g.lineWidth = 46; trace(g, k);
        if (k === 'swords') { g.filter = 'blur(8px)'; spark(g, 0); }
      }),
      // The colour of the face. Mid grey is the clean body; lighter is dust and rubbing; then the cut:
      // its far wall in shadow, its near wall catching light, a dark floor, and dust lying along it.
      face: sheet(512, (g) => {
        g.fillStyle = '#b9b9b9'; g.fillRect(0, 0, 1024, 1024);
        soft(g, dust, '255,246,226', 2.5); soft(g, corners, '255,250,240', 1.7);
        for (const [x, y, s, a, pale] of specks) { g.fillStyle = pale ? 'rgba(255,250,238,' + a + ')' : 'rgba(0,0,0,' + a + ')'; g.fillRect(x, y, s, s); }
        lines(g, rubs, '255,250,240', 1.9); lines(g, scratches, '255,255,255', 1.6);
        g.filter = 'blur(2px)'; pen(g, '#000', 52, -4); pen(g, '#e6e6e6', 52, 4); g.filter = 'none';
        pen(g, '#101010', 42, 0);
        g.setLineDash(dash); g.lineDashOffset = dashAt;
        g.filter = 'blur(3px)'; pen(g, 'rgba(236,228,208,.42)', 24, 2); g.filter = 'none'; g.setLineDash([]);
      }),
      // How deep: grey is the face, black the bottom of the cut, its walls sloping.
      depth: sheet(256, (g) => {
        g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, 1024, 1024);
        lines(g, scratches, '0,0,0', 2.4);
        g.filter = 'blur(6px)'; pen(g, '#000', 50, 0); g.filter = 'blur(2px)'; pen(g, '#000', 36, 0);
      }),
      // How rough (green): dust is the roughest, rubbed and scratched places a little smoother.
      rough: sheet(256, (g) => {
        g.fillStyle = 'rgb(0,200,0)'; g.fillRect(0, 0, 1024, 1024);
        soft(g, dust, '0,255,0', 3); soft(g, corners, '0,140,0', 1.2);
        lines(g, rubs, '0,135,0', 1.5); lines(g, scratches, '0,110,0', 2);
      }),
    };
  }

  // The bevels and the cut corners take the knocks: the same dust and scratches as the faces, the coating
  // rubbed pale in uneven patches and streaks, and small nicks.
  const edge = () => sheet(512, (g) => {
    const r = rng(4711);
    g.fillStyle = '#b9b9b9'; g.fillRect(0, 0, 1024, 1024);
    for (let n = 0; n < 210; n++) { const x = r() * 1024, y = r() * 1024, rad = 30 + r() * 130, f = g.createRadialGradient(x, y, 0, x, y, rad); f.addColorStop(0, 'rgba(255,248,232,' + (0.26 + r() * 0.48) + ')'); f.addColorStop(1, 'rgba(255,248,232,0)'); g.fillStyle = f; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    g.lineCap = 'round';
    for (let n = 0; n < 950; n++) { const x = r() * 1024, y = r() * 1024, a = r() * Math.PI, len = 6 + r() * r() * 90; g.strokeStyle = 'rgba(255,252,242,' + (0.08 + r() * 0.3) + ')'; g.lineWidth = 0.8 + r() * 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke(); }
    for (let n = 0; n < 2600; n++) { g.fillStyle = r() < 0.65 ? 'rgba(255,250,238,' + (0.06 + r() * 0.24) + ')' : 'rgba(0,0,0,' + (0.1 + r() * 0.3) + ')'; const d = 0.6 + r() * 1.8; g.fillRect(r() * 1024, r() * 1024, d, d); }
    for (let n = 0; n < 380; n++) { const x = r() * 1024, y = r() * 1024, d = 1.5 + r() * 5.5; g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.arc(x + 1.2, y + 1.2, d, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.62)'; g.beginPath(); g.arc(x, y, d, 0, 7); g.fill(); }
  });

  // The table: matte dark stone under one pool of light, with a fine grain and faint veins so the dice read
  // as small. The picture covers the middle 18 units of the table (TABLE_SPAN in the app's table.ts); it
  // is drawn as on a sheet of 30, of which that is the middle.
  const table = () => sheet(1024, (g) => {
    const q = rng(99), k = 30 / 18;
    g.fillStyle = '#05070d'; g.fillRect(0, 0, 1024, 1024);
    g.translate(512, 512); g.scale(k, k); g.translate(-512, -512);
    const pool = g.createRadialGradient(512, 530, 0, 512, 530, 250);
    pool.addColorStop(0, '#2b3854'); pool.addColorStop(0.5, '#141c2d'); pool.addColorStop(1, '#05070d');
    g.fillStyle = pool; g.fillRect(0, 0, 1024, 1024);
    for (let n = 0; n < 26000; n++) { g.fillStyle = q() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.12)'; g.fillRect(200 + q() * 624, 200 + q() * 624, 0.8, 0.8); }
    // veins in the stone: fine pale and dark lines that wander
    g.lineCap = g.lineJoin = 'round';
    for (let n = 0; n < 60; n++) { let x = 260 + q() * 500, y = 260 + q() * 500, a = q() * 6.28; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 9; s++) { a += (q() - 0.5) * 1.2; x += Math.cos(a) * (8 + q() * 22); y += Math.sin(a) * (8 + q() * 22); g.lineTo(x, y); } g.strokeStyle = n % 3 ? 'rgba(160,185,240,' + (0.03 + q() * 0.05) + ')' : 'rgba(0,0,0,' + (0.08 + q() * 0.1) + ')'; g.lineWidth = 0.35 + q() * 0.7; g.stroke(); }
  });

  // The arena ring cut into the table, with the Arena mark at its middle: white on black, for the table to
  // draw as a pale line with its shadow beside it. The picture covers RING_SPAN units (table.ts); the ring
  // itself is 2.05 units across its radius.
  const ring = () => {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const g = c.getContext('2d'), R = 512 / 1.15;
    g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024);
    g.translate(512, 512); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, d = 0.055; g.globalAlpha = i % 2 ? 0.1 : 0.22; g.beginPath(); g.moveTo(Math.cos(a - d) * R * 0.5, Math.sin(a - d) * R * 0.5); g.lineTo(Math.cos(a - d) * R * 0.93, Math.sin(a - d) * R * 0.93); g.lineTo(Math.cos(a + d) * R * 0.93, Math.sin(a + d) * R * 0.93); g.lineTo(Math.cos(a + d) * R * 0.5, Math.sin(a + d) * R * 0.5); g.closePath(); g.fill(); }
    g.globalAlpha = 1; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke();
    g.lineWidth = 2; g.globalAlpha = 0.7; g.beginPath(); g.arc(0, 0, R * 0.93, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, R * 0.5, 0, 7); g.stroke();
    g.setLineDash([3, 14]); g.lineWidth = 3; g.globalAlpha = 0.8; g.beginPath(); g.arc(0, 0, R * 0.44, 0, 7); g.stroke(); g.setLineDash([]);
    for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2, long = i % 6 === 0; g.globalAlpha = long ? 0.9 : 0.5; g.lineWidth = long ? 3 : 1.6; g.beginPath(); g.moveTo(Math.cos(a) * R * (long ? 0.955 : 0.97), Math.sin(a) * R * (long ? 0.955 : 0.97)); g.lineTo(Math.cos(a) * R * 0.992, Math.sin(a) * R * 0.992); g.stroke(); }
    // the Arena mark: two swords crossed, and the spark where they meet
    const s = 2.5;
    g.globalAlpha = 0.85;
    for (const side of [1, -1]) { g.save(); g.translate(side * 4.23 * s, 4.23 * s); g.rotate((-side * Math.PI) / 4); g.scale(s, s); g.lineWidth = 3.2 / s; g.stroke(SWORD); g.restore(); }
    g.save(); g.translate(-50 * s, -50 * s); g.scale(s, s); g.fill(SPARK); g.restore();
    return c;
  };

  // ---- sound, made from noise and tones: the toss, a knock, the neon cutting out, a tick as each die
  // lights, and a few notes for the total.
  const RATE = 22050;
  async function sound(seconds, score) {
    const a = new OfflineAudioContext(1, Math.ceil(RATE * seconds), RATE), out = a.createGain(), r = rng(31337);
    out.gain.value = 0.9; out.connect(a.destination);
    const hiss = a.createBuffer(1, RATE, RATE), d = hiss.getChannelData(0);
    for (let n = 0; n < d.length; n++) d[n] = r() * 2 - 1;
    const burst = (at, dur, type, freq, gain, q) => {
      const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      src.buffer = hiss; f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
      g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      src.connect(f).connect(g).connect(out); src.start(at, r() * 0.5); src.stop(at + dur + 0.03);
    };
    const tone = (at, dur, type, f0, f1, gain) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, at); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur);
      g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(out); o.start(at); o.stop(at + dur + 0.03);
    };
    score(burst, tone);
    return (await a.startRendering()).getChannelData(0);
  }
  const hum = (burst, tone) => { burst(0, 0.09, 'highpass', 2800, 0.3); tone(0, 1.4, 'sawtooth', 98, 98, 0.045); tone(0, 1.4, 'sine', 196, 196, 0.05); };
  const SOUNDS = {
    toss: [0.3, (burst) => burst(0, 0.26, 'bandpass', 900, 0.32, 0.7)],
    knock: [0.14, (burst, tone) => { burst(0, 0.05, 'bandpass', 2300, 0.55, 1.3); tone(0, 0.1, 'triangle', 190, 70, 0.5); }],
    down: [0.34, (burst, tone) => tone(0, 0.3, 'sine', 240, 55, 0.2)],
    tick1: [0.32, (burst, tone) => { burst(0, 0.045, 'highpass', 3600, 0.25); tone(0, 0.28, 'triangle', 523, 523, 0.22); }],
    tick2: [0.32, (burst, tone) => { burst(0, 0.045, 'highpass', 3600, 0.25); tone(0, 0.28, 'triangle', 659, 659, 0.22); }],
    tick3: [0.32, (burst, tone) => { burst(0, 0.045, 'highpass', 3600, 0.25); tone(0, 0.28, 'triangle', 784, 784, 0.22); }],
    total: [1.5, (burst, tone) => { hum(burst, tone); tone(0, 0.6, 'sine', 1047, 1047, 0.2); tone(0.09, 0.8, 'sine', 1568, 1568, 0.16); }],
    lucky: [1.5, (burst, tone) => { hum(burst, tone); [523, 659, 784, 1047, 1319, 1568].forEach((f, n) => tone(n * 0.075, 0.7, 'triangle', f, f, 0.17)); burst(0, 0.8, 'highpass', 6500, 0.07); }],
    dud: [1, (burst, tone) => { tone(0, 0.9, 'sine', 150, 68, 0.22); tone(0, 0.9, 'triangle', 75, 40, 0.14); }],
  };
  // A sound as a .wav file's bytes (16-bit, one channel), in base64.
  const wav = (samples) => {
    const bytes = new Uint8Array(44 + samples.length * 2), v = new DataView(bytes.buffer), put = (at, s) => [...s].forEach((ch, n) => v.setUint8(at + n, ch.charCodeAt(0)));
    put(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, samples.length * 2, true);
    samples.forEach((s, n) => v.setInt16(44 + n * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
    let text = ''; for (let n = 0; n < bytes.length; n += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(n, n + 0x8000));
    return btoa(text);
  };

  // Everything, as files: name → base64.
  const ORDER = ['skull', 'three', 'four', 'swords'];
  window.bakeDice = async () => {
    await document.fonts.load('400 300px "Bebas Neue"');
    const files = {}, jpeg = (canvas, q) => canvas.toDataURL('image/jpeg', q).split(',')[1];
    // One sheet for each kind of surface, three tiles by two: the four marks, the edge wear, and a worn face
    // with no mark (for dice whose marks are laid on in the app). A phone then opens six pictures, not twenty-two, and a die is drawn in one go. The order is
    // TILE in the app's engine.ts.
    const maps = Object.fromEntries(ORDER.map((k) => [k, face(k)])), worn = edge(), blank = face('blank');
    const sheetOf = (tile, fill, parts) => { const c = document.createElement('canvas'); c.width = tile * 3; c.height = tile * 2; const g = c.getContext('2d'); g.fillStyle = fill; g.fillRect(0, 0, c.width, c.height); parts.forEach((p, n) => { if (p) g.drawImage(p, (n % 3) * tile, Math.floor(n / 3) * tile, tile, tile); }); return c; };
    files['faces.jpg'] = jpeg(sheetOf(512, '#b9b9b9', [...ORDER.map((k) => maps[k].face), worn, blank.face]), 0.9);
    files['glow.jpg'] = jpeg(sheetOf(512, '#000', ORDER.map((k) => maps[k].glow)), 0.9);
    files['halo.jpg'] = jpeg(sheetOf(256, '#000', ORDER.map((k) => maps[k].halo)), 0.86);
    // Off the faces the edges are flat (no cut to shade) and a little smoother than dust.
    files['depth.jpg'] = jpeg(sheetOf(256, '#9a9a9a', [...ORDER.map((k) => maps[k].depth), null, blank.depth]), 0.9);
    files['rough.jpg'] = jpeg(sheetOf(256, 'rgb(0,204,0)', [...ORDER.map((k) => maps[k].rough), null, blank.rough]), 0.9);
    files['table.jpg'] = jpeg(table(), 0.84);
    files['ring.jpg'] = jpeg(ring(), 0.88);
    for (const [name, [seconds, score]] of Object.entries(SOUNDS)) files[name + '.wav'] = wav(await sound(seconds, score));
    return files;
  };
})();
