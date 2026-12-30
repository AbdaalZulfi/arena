// Sin: a crown for a deadly sin. A near-black abyssal ring with a demon's crown: ridged horns curving up
// round the top, a slit-pupilled eye in a sigil between them, smoke coiling round the outside in two
// bands that turn against each other, the inner edge pulsing in the sin's colour, wisps rising.
//
// opts.variant picks the sin: gluttony, greed, envy, wrath, lust, pride (the default), or supreme: Seven Sins
// Supreme, near-black with seven gems round the ring, one per sin, each pulsing in turn.
// Every coloured part reads its colour from the variant's palette, so the five share one design.

(() => {
/** The seven sins' colours, in the order their gems pulse (clockwise from the bottom). */
const SINS = [
  [226, 44, 44], // wrath: red
  [238, 96, 18], // gluttony: orange
  [176, 190, 30], // greed: chartreuse
  [8, 168, 118], // envy: emerald
  [56, 189, 248], // sloth: sky blue
  [134, 72, 245], // pride: violet
  [236, 72, 153], // lust: pink
];

/** main: the sin's colour; glow: the same, brighter, for light; light: its highlight; deep: its shadow. */
const PALETTES = {
  gluttony: { main: [194, 65, 12], glow: [246, 110, 24], light: [254, 208, 160], deep: [62, 18, 5] },
  greed: { main: [163, 176, 24], glow: [196, 214, 36], light: [238, 246, 160], deep: [44, 50, 6] },
  envy: { main: [5, 150, 105], glow: [14, 196, 138], light: [160, 244, 208], deep: [3, 48, 36] },
  pride: { main: [124, 58, 237], glow: [150, 96, 250], light: [224, 214, 254], deep: [36, 14, 88] },
  wrath: { main: [200, 34, 34], glow: [240, 68, 56], light: [254, 202, 196], deep: [64, 8, 8] },
  lust: { main: [219, 39, 119], glow: [244, 96, 168], light: [252, 208, 230], deep: [74, 10, 44] },
  supreme: { main: [200, 200, 214], glow: [232, 232, 244], light: [255, 255, 255], deep: [30, 30, 40], seven: true },
};

const DEG = Math.PI / 180;
const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, x) => [lerp(a[0], b[0], x), lerp(a[1], b[1], x), lerp(a[2], b[2], x)];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** Where the seven gems sit: the first at the bottom, then clockwise. */
const gemAngle = (i) => Math.PI / 2 + (i * TAU) / 7;

/** The light's colour at an angle round the ring: the sin's own, or on Supreme the nearest sins' blended. */
function hueAt(pal, th) {
  if (!pal.seven) return pal.glow;
  let x = ((th - Math.PI / 2) / TAU) % 1;
  if (x < 0) x += 1;
  x *= 7;
  // In steps, so the sprites made from these colours stay few.
  const i = Math.floor(x);
  const f = Math.round(smooth(x - i) * 4) / 4;
  return mix(SINS[i % 7], SINS[(i + 1) % 7], f);
}
/** The light's colour at a moment: on Supreme, the sin whose gem is pulsing now. */
function hueNow(pal, t) {
  if (!pal.seven) return pal.glow;
  const x = (t % 1) * 7;
  const i = Math.floor(x);
  return mix(SINS[i % 7], SINS[(i + 1) % 7], Math.round(smooth(x - i) * 8) / 8);
}
/** The pulse that runs round the ring once per loop from the bottom: how strongly it lights angle th. */
function pulseAt(t, th, sharp = 10) {
  return Math.pow(Math.max(0, Math.cos(th - Math.PI / 2 - TAU * t)), sharp);
}

registerTheme({
  id: 'sin',
  name: 'Sin',
  seconds: 4,
  fps: 24,
  draw(ctx, t, opts = {}) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    // Designed on a 512 canvas (the face's radius 188, the margin 68); everything scales with the canvas.
    const k = S / 512;
    const R2 = R1 + 17 * k;
    const pal = PALETTES[opts.variant] ?? PALETTES.pride;
    const o = { S, c, k, R1, R2, pal };

    backGlow(ctx, t, o);
    smoke(ctx, t, o, { n: 4, dir: -1, r: 22, amp: 6.5, span: 1.2, size: 9.5, seed: 8, alpha: 0.8 });
    smoke(ctx, t, o, { n: 3, dir: 1, r: 11, amp: 5.5, span: 1.65, size: 11, seed: 3, alpha: 1 });
    spikes(ctx, t, o);
    for (const side of [-1, 1]) {
      horn(ctx, t, o, { side, base: 270, from: 57, to: 43, w0: 7.5, rise: 22 });
      horn(ctx, t, o, { side, base: 90, from: 31, to: 17, w0: 6, rise: 17 });
      horn(ctx, t, o, { side, base: 270, from: 35, to: 11.5, w0: 12.5, rise: 34 });
    }
    ring(ctx, t, o);
    if (pal.seven) {
      for (let i = 0; i < 7; i++) gem(ctx, t, o, gemAngle(i), SINS[i], Math.pow(Math.max(0, Math.cos(TAU * (t - i / 7))), 5), 6.8);
    } else {
      gem(ctx, t, o, gemAngle(0), opts.gem ? hex(opts.gem) : pal.glow, 0.45 + 0.3 * wave(t, 2), 7.4);
    }
    eye(ctx, t, o);
    wisps(ctx, t, o, { seed: 5, count: 80 });
    clearFace(ctx, c, c, R1, 0.5);
    fadeToEdge(ctx, 0.94);
  },
  /** Behind initials when there's no photo: the abyss, a seven-pointed sigil lit point by point, smoke. */
  inner(ctx, t, opts = {}) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    const k = S / 512;
    const pal = PALETTES[opts.variant] ?? PALETTES.pride;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R1, 0, TAU);
    ctx.clip();
    const g = ctx.createRadialGradient(c, c + R1 * 0.95, R1 * 0.1, c, c + R1 * 0.2, R1 * 1.3);
    g.addColorStop(0, rgba(mix(pal.deep, pal.main, pal.seven ? 0.1 : 0.45)));
    g.addColorStop(0.42, rgba(mix([6, 6, 9], pal.deep, 0.6)));
    g.addColorStop(1, '#050507');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // The sigil: a seven-pointed star in two circles; a light walks its points, one per sin.
    const Rs = R1 * 0.8;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    const breathe = 0.75 + 0.25 * wave(t, 1);
    for (const [r, w, a] of [[Rs, 1.4, 0.26], [Rs * 1.09, 0.9, 0.18]]) {
      ctx.beginPath();
      ctx.arc(c, c, r, 0, TAU);
      ctx.strokeStyle = rgba(pal.glow, a * breathe);
      ctx.lineWidth = w * k;
      ctx.stroke();
    }
    ctx.beginPath();
    for (let i = 0; i <= 7; i++) {
      const [x, y] = polar(c, c, Rs, gemAngle(i * 3));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(pal.glow, 0.2 * breathe);
    ctx.lineWidth = 1.5 * k;
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const th = gemAngle(i);
      const [x, y] = polar(c, c, Rs, th);
      const hit = Math.pow(Math.max(0, Math.cos(TAU * (t - i / 7))), 5);
      const col = pal.seven ? SINS[i] : pal.glow;
      const s = (7 + 9 * hit) * k;
      ctx.globalAlpha = 0.4 + 0.6 * hit;
      ctx.drawImage(sprite(rgba(col), 64), x - s, y - s, s * 2, s * 2);
    }
    // A glow from below, and smoke crossing.
    ctx.globalAlpha = 0.3 + 0.12 * wave(t, 2);
    ctx.drawImage(sprite(rgba(hueNow(pal, t)), 64), c - R1, c + R1 * 0.4, R1 * 2, R1 * 1.25);
    const rnd = seeded(29);
    const puff = sprite(rgba(mix(pal.deep, pal.glow, 0.5)), 64);
    for (let i = 0; i < 12; i++) {
      const age = lifeAt(t, 1, rnd());
      const x = c + (rnd() * 2 - 1) * R1 * 0.8 + (age - 0.5) * R1 * 0.4 * (rnd() < 0.5 ? -1 : 1);
      const y = c + (rnd() * 1.5 - 0.5) * R1 - age * R1 * 0.2;
      const s = (0.3 + rnd() * 0.35) * R1;
      ctx.globalAlpha = Math.sin(Math.PI * age) * 0.2;
      ctx.drawImage(puff, x - s, y - s * 0.7, s * 2, s * 1.4);
    }
    ctx.restore();
    // Dark in the middle for the initials, darker at the rim under the ring.
    const v = ctx.createRadialGradient(c, c, R1 * 0.1, c, c, R1);
    v.addColorStop(0, 'rgba(3,3,5,0.5)');
    v.addColorStop(0.5, 'rgba(3,3,5,0.15)');
    v.addColorStop(0.8, 'rgba(3,3,5,0)');
    v.addColorStop(1, 'rgba(3,3,5,0.75)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, S, S);
    ctx.restore();
  },
});

function backGlow(ctx, t, o) {
  const { c, k, R2, pal } = o;
  const n = 28;
  const s = 46 * k;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const th = (i / n) * TAU;
    const [x, y] = polar(c, c, R2 + 4 * k, th);
    // Stronger behind the horns, so they stand out dark against it.
    const up = Math.max(0, -Math.sin(th));
    ctx.globalAlpha = (pal.seven ? 0.2 : 0.24) * (0.8 + 0.2 * wave(t, 2, (2 * i) / n)) * (1 + 0.7 * up) + 0.2 * pulseAt(t, th, 6);
    ctx.drawImage(sprite(rgba(hueAt(pal, th)), 64), x - s, y - s, s * 2, s * 2);
  }
  ctx.restore();
}

/**
 * A band of smoke tendrils turning round the ring (dir 1 clockwise, -1 against it). All of a band's
 * tendrils are the same shape and evenly spaced, so one n-th of a turn per loop brings it back to itself.
 */
function smoke(ctx, t, o, f) {
  const { c, k, R2, pal } = o;
  const M = 92;
  const body = mix(pal.deep, pal.glow, pal.seven ? 0.3 : 0.4);
  for (let j = 0; j < f.n; j++) {
    const head = f.dir * ((TAU * t) / f.n) + (j * TAU) / f.n + f.seed;
    const rnd = seeded(f.seed);
    for (let i = 0; i < M; i++) {
      const u = i / (M - 1);
      const th = head - f.dir * u * f.span;
      // It coils: waves run down its length, and it curls in toward the ring at its head.
      const coil = Math.sin(TAU * (1.4 * u - 2 * t) + f.seed) * f.amp * (0.4 + 0.6 * u);
      const r = R2 + (f.r + coil) * k;
      const drift = (rnd() - 0.5) * 7 * k;
      let [x, y] = polar(c, c, r, th);
      // Its head curls over on itself.
      const curl = Math.max(0, 1 - u / 0.22);
      if (curl > 0) {
        const ca = th + f.dir * (Math.PI * 0.5 + curl * curl * TAU * 0.8);
        const cr = 6.5 * k * Math.sin(Math.PI * Math.min(1, curl * 1.15));
        x += Math.cos(ca) * cr;
        y += Math.sin(ca) * cr;
      }
      const fat = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.6)), 0.7);
      const s = f.size * k * (0.5 + 0.75 * fat) * (0.85 + rnd() * 0.3);
      const a = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.8) * f.alpha;
      ctx.globalCompositeOperation = 'source-over';
      // The body billows loosely round a brighter thread that runs true through its heart.
      const bx = x + Math.cos(th) * drift;
      const by = y + Math.sin(th) * drift;
      ctx.globalAlpha = 0.26 * a;
      ctx.drawImage(sprite(rgba(body), 64), bx - s, by - s, s * 2, s * 2);
      ctx.globalCompositeOperation = 'lighter';
      const col = sprite(rgba(hueAt(pal, th)), 64);
      ctx.globalAlpha = 0.1 * a * (1 - u * 0.4);
      const s2 = s * 0.9;
      ctx.drawImage(col, bx - s2, by - s2, s2 * 2, s2 * 2);
      ctx.globalAlpha = 0.2 * a * Math.pow(1 - u, 1.1);
      const s3 = s * (0.2 + 0.22 * fat);
      ctx.drawImage(col, x - s3, y - s3, s3 * 2, s3 * 2);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

/**
 * A horn growing out of the ring and curving along it toward the top (base 270) or the bottom (90):
 * from..to are degrees away from that point, rise how far it lifts off the ring. Ridged, near-black
 * at the root, ashen at the tip, rim-lit in the sin's colour.
 */
function horn(ctx, t, o, f) {
  const { c, k, R2, pal } = o;
  const N = 26;
  const sway = 0.6 * wave(t, 1, f.side > 0 ? 0.1 : 0.6);
  // It rises off the ring first, then bends over toward the middle: a horn, not a spike.
  const spine = (s) => {
    const dir = f.base === 270 ? f.side : -f.side;
    const a = (f.base + dir * lerp(f.from, f.to, Math.pow(s, 1.7))) * DEG;
    const rad = R2 + (-4 + (f.rise + sway) * (1 - Math.pow(1 - s, 1.75))) * k;
    return polar(c, c, rad, a);
  };
  const half = (s) => (f.w0 * Math.pow(1 - s, 0.78) + 0.2) * k;
  const out = [];
  const inn = [];
  const mid = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const [x, y] = spine(s);
    const [x1, y1] = spine(Math.min(1, s + 0.01));
    const [x0, y0] = spine(Math.max(0, s - 0.01));
    const tl = Math.hypot(x1 - x0, y1 - y0) || 1;
    let nx = -(y1 - y0) / tl;
    let ny = (x1 - x0) / tl;
    // The normal that points away from the middle of the ring is the horn's outer edge.
    if (nx * (x - c) + ny * (y - c) < 0) {
      nx = -nx;
      ny = -ny;
    }
    const w = half(s);
    out.push([x + nx * w, y + ny * w]);
    inn.push([x - nx * w, y - ny * w]);
    mid.push([x, y, nx, ny, w]);
  }
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(out[0][0], out[0][1]);
    for (let i = 1; i <= N; i++) ctx.lineTo(out[i][0], out[i][1]);
    for (let i = N; i >= 0; i--) ctx.lineTo(inn[i][0], inn[i][1]);
    ctx.closePath();
  };
  const [bx, by] = mid[0];
  const [tx, ty] = mid[N];
  const g = ctx.createLinearGradient(bx, by, tx, ty);
  g.addColorStop(0, '#040406');
  g.addColorStop(0.3, '#191820');
  g.addColorStop(0.62, '#45434F');
  g.addColorStop(0.86, rgba(mix([120, 116, 134], pal.light, 0.25)));
  g.addColorStop(1, rgba(mix([214, 210, 224], pal.light, 0.4)));
  ctx.save();
  ctx.lineJoin = 'round';
  shape();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  shape();
  ctx.clip();
  // The inner side is in shade; the outer side catches the sin's light.
  ctx.beginPath();
  ctx.moveTo(inn[0][0], inn[0][1]);
  for (let i = 1; i <= N; i++) ctx.lineTo(inn[i][0], inn[i][1]);
  for (let i = N; i >= 0; i--) ctx.lineTo(mid[i][0] - mid[i][2] * mid[i][4] * 0.15, mid[i][1] - mid[i][3] * mid[i][4] * 0.15);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(out[0][0], out[0][1]);
  for (let i = 1; i <= N; i++) ctx.lineTo(out[i][0], out[i][1]);
  for (let i = N; i >= 0; i--) ctx.lineTo(mid[i][0] + mid[i][2] * mid[i][4] * 0.5, mid[i][1] + mid[i][3] * mid[i][4] * 0.5);
  ctx.closePath();
  ctx.fillStyle = rgba(mix([200, 196, 214], pal.light, 0.5), 0.2);
  ctx.fill();
  // Ridges: growth rings across it, closer toward the tip.
  for (let j = 1; j <= 9; j++) {
    const i = Math.round(N * (1 - Math.pow(1 - j / 11, 1.25)));
    const m = mid[i];
    const m2 = mid[Math.min(N, i + 1)];
    const bow = m[4] * 0.55;
    const dx = m2[0] - m[0];
    const dy = m2[1] - m[1];
    const dl = Math.hypot(dx, dy) || 1;
    for (const [off, style, w] of [[0, 'rgba(0,0,0,0.6)', 1.3], [1.3, rgba(mix([190, 186, 204], pal.light, 0.5), 0.22), 0.9]]) {
      const ox = (dx / dl) * off * k;
      const oy = (dy / dl) * off * k;
      ctx.beginPath();
      ctx.moveTo(inn[i][0] + ox, inn[i][1] + oy);
      ctx.quadraticCurveTo(m[0] + (dx / dl) * bow + ox, m[1] + (dy / dl) * bow + oy, out[i][0] + ox, out[i][1] + oy);
      ctx.strokeStyle = style;
      ctx.lineWidth = w * k;
      ctx.stroke();
    }
  }
  ctx.restore();
  shape();
  ctx.lineWidth = 1.4 * k;
  ctx.strokeStyle = '#020203';
  ctx.stroke();
  // The rim light, in the sin's colour, breathing.
  ctx.globalCompositeOperation = 'lighter';
  const a0 = Math.atan2(by - c, bx - c);
  ctx.beginPath();
  ctx.moveTo(out[2][0], out[2][1]);
  for (let i = 3; i <= N; i++) ctx.lineTo(out[i][0], out[i][1]);
  ctx.strokeStyle = rgba(hueAt(pal, a0), 0.55 + 0.25 * wave(t, 2, 0.1));
  ctx.lineWidth = 1.5 * k;
  ctx.stroke();
  const s = 7 * k;
  ctx.globalAlpha = 0.5 + 0.2 * wave(t, 2, 0.1);
  ctx.drawImage(sprite(rgba(hueAt(pal, a0)), 32), tx - s, ty - s, s * 2, s * 2);
  ctx.restore();
}

/** Shards of the abyss bristling round the outside of the ring: a crown's teeth, rim-lit in the sin's colour. */
const SPIKES = (() => {
  const rnd = seeded(41);
  const n = 44;
  return Array.from({ length: n }, (_, i) => ({ th: ((i + 0.5 + (rnd() - 0.5) * 0.5) / n) * TAU, h: 6 + rnd() * 9, w: 3.4 + rnd() * 1.8, lean: (rnd() - 0.5) * 0.5, jp: rnd() }));
})();
function spikes(ctx, t, o) {
  const { c, k, R2, pal } = o;
  for (const f of SPIKES) {
    // Taller toward the top: it is a crown. None under the eye.
    const up = (1 - Math.sin(f.th)) / 2;
    const fromTop = Math.abs(Math.atan2(Math.cos(f.th), -Math.sin(f.th)));
    if (fromTop < 0.17) continue;
    const h = f.h * lerp(0.75, 1.5, up) * k;
    const w = f.w * k;
    const [x, y] = polar(c, c, R2 - 2 * k, f.th);
    const col = hueAt(pal, f.th);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(f.th + f.lean);
    const g = ctx.createLinearGradient(0, 0, h, 0);
    g.addColorStop(0, '#030304');
    g.addColorStop(0.55, '#1C1B24');
    g.addColorStop(1, rgba(mix([96, 94, 112], col, 0.45)));
    ctx.beginPath();
    ctx.moveTo(0, -w);
    ctx.quadraticCurveTo(h * 0.45, -w * 0.5, h, 0);
    ctx.quadraticCurveTo(h * 0.45, w * 0.5, 0, w);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.1 * k;
    ctx.strokeStyle = '#010102';
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.moveTo(h * 0.25, -w * 0.62);
    ctx.quadraticCurveTo(h * 0.55, -w * 0.36, h * 0.97, -0.2 * k);
    ctx.strokeStyle = rgba(col, 0.45 + 0.25 * wave(t, 2, f.jp) + 0.3 * pulseAt(t, f.th, 8));
    ctx.lineWidth = 1 * k;
    ctx.stroke();
    ctx.restore();
  }
}

/** Runes cut into the ring: a few strokes each, drawn at the origin, about 6 tall. */
const RUNES = [
  (g, u) => { g.moveTo(0, -3 * u); g.lineTo(0, 3 * u); g.moveTo(-1.6 * u, -1 * u); g.lineTo(1.6 * u, -2.4 * u); },
  (g, u) => { g.moveTo(-1.8 * u, 3 * u); g.lineTo(0, -3 * u); g.lineTo(1.8 * u, 3 * u); },
  (g, u) => { g.moveTo(0, -3 * u); g.lineTo(1.8 * u, 0); g.lineTo(0, 3 * u); g.lineTo(-1.8 * u, 0); g.closePath(); },
  (g, u) => { g.moveTo(-1.6 * u, -2.6 * u); g.lineTo(1.6 * u, 2.6 * u); g.moveTo(1.6 * u, -2.6 * u); g.lineTo(-1.6 * u, 2.6 * u); },
  (g, u) => { g.moveTo(-1.4 * u, -3 * u); g.lineTo(-1.4 * u, 3 * u); g.moveTo(1.4 * u, -3 * u); g.lineTo(1.4 * u, 1 * u); },
  (g, u) => { g.moveTo(1.6 * u, -3 * u); g.lineTo(-1.2 * u, -0.6 * u); g.lineTo(1.4 * u, 0.6 * u); g.lineTo(-1.6 * u, 3 * u); },
  (g, u) => { g.moveTo(0, -3 * u); g.lineTo(0, 3 * u); g.moveTo(0, -0.4 * u); g.lineTo(1.8 * u, -2.4 * u); g.moveTo(0, 0.6 * u); g.lineTo(1.8 * u, 2.6 * u); },
];
const RUNE_ORDER = (() => {
  const rnd = seeded(13);
  return Array.from({ length: 49 }, () => Math.floor(rnd() * RUNES.length));
})();

/** The ring: abyssal metal in two bands, runes round the outer one, the inner edge alight in the sin's colour. */
function ring(ctx, t, o) {
  const { c, k, R1, R2, pal } = o;
  const band = (a, b) => {
    ctx.beginPath();
    ctx.arc(c, c, b, 0, TAU);
    ctx.arc(c, c, a, 0, TAU, true);
    ctx.closePath();
  };
  const Rm = R1 + (R2 - R1) * 0.32;
  const metal = (a, b, stops) => {
    const g = ctx.createRadialGradient(c, c, a, c, c, b);
    stops.forEach(([at, col]) => g.addColorStop(at, col));
    band(a, b);
    ctx.fillStyle = g;
    ctx.fill();
  };
  const tint = (grey, x) => rgba(mix(grey, pal.main, x));
  metal(Rm, R2, [
    [0, '#020203'],
    [0.2, '#0A0A0E'],
    [0.46, tint([24, 24, 32], 0.08)],
    [0.58, tint([44, 43, 55], 0.12)],
    [0.64, tint([92, 90, 110], 0.18)],
    [0.7, tint([34, 33, 43], 0.1)],
    [0.88, '#09090C'],
    [1, '#020203'],
  ]);
  metal(R1, Rm, [[0, '#030304'], [0.5, rgba(mix([10, 10, 14], pal.deep, 0.75))], [1, '#060608']]);
  ctx.save();
  band(R1, R2);
  ctx.clip();
  const lit = ctx.createConicGradient(-Math.PI * 0.75, c, c);
  lit.addColorStop(0, 'rgba(225,225,245,0.14)');
  lit.addColorStop(0.22, 'rgba(225,225,245,0)');
  lit.addColorStop(0.5, 'rgba(0,0,0,0.45)');
  lit.addColorStop(0.78, 'rgba(0,0,0,0)');
  lit.addColorStop(1, 'rgba(225,225,245,0.14)');
  ctx.fillStyle = lit;
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  // The sheen: once round per loop, the other way from the pulse.
  const sheen = ctx.createConicGradient(-TAU * t - Math.PI / 2, c, c);
  const shine = mix([235, 235, 245], pal.light, 0.5);
  sheen.addColorStop(0, rgba(shine, 0));
  sheen.addColorStop(0.02, rgba(shine, 0.6));
  sheen.addColorStop(0.05, rgba(shine, 0));
  sheen.addColorStop(1, rgba(shine, 0));
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = sheen;
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  ctx.restore();
  const arc = (r, style, w, a0 = 0, a1 = TAU) => {
    ctx.beginPath();
    ctx.arc(c, c, r, a0, a1);
    ctx.strokeStyle = style;
    ctx.lineWidth = w;
    ctx.stroke();
  };
  arc(R2 - 1.6 * k, 'rgba(214,212,232,0.4)', 1.2 * k);
  arc(Rm + 1.2 * k, 'rgba(190,188,214,0.3)', 1 * k);
  arc(Rm, 'rgba(0,0,0,0.85)', 1.4 * k);
  arc(R2 + 0.8 * k, 'rgba(0,0,0,0.9)', 1.8 * k);
  arc(R1 - 0.4 * k, 'rgba(0,0,0,0.9)', 1.6 * k);
  // The inner edge: alight in the sin's colour, breathing, with the pulse running round it.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const breathe = 0.62 + 0.2 * wave(t, 2);
  const edge = (alpha, lighten) => {
    const g = ctx.createConicGradient(gemAngle(0), c, c);
    for (let i = 0; i <= 7; i++) g.addColorStop(i / 7, rgba(mix(pal.seven ? SINS[i % 7] : pal.glow, pal.light, lighten), alpha));
    return g;
  };
  arc(R1 + 2.7 * k, edge(0.55 * breathe, 0), 4.4 * k);
  arc(R1 + 2.7 * k, edge(0.9 * breathe, 0.6), 1.2 * k);
  // The pulse: a comet of light, its head at the gem that is pulsing.
  const comet = ctx.createConicGradient(gemAngle(0) + TAU * (t - 0.2), c, c);
  const now = mix(hueNow(pal, t), pal.light, 0.35);
  comet.addColorStop(0, rgba(now, 0));
  comet.addColorStop(0.2, rgba(now, 0.95));
  comet.addColorStop(0.225, rgba(now, 0));
  comet.addColorStop(1, rgba(now, 0));
  arc(R1 + 2.7 * k, comet, 5.5 * k);
  ctx.restore();
  // Runes round the outer band, each lit as the pulse passes it (none where a gem sits).
  const mid = (Rm + R2) / 2;
  const count = RUNE_ORDER.length;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < count; i++) {
    const a = gemAngle(0) + ((i + 0.5) / count) * TAU;
    const near = pal.seven ? Math.abs(((i + 0.5) / count) * 7 - Math.round(((i + 0.5) / count) * 7)) < 0.2 : i === 0 || i === count - 1;
    if (near) continue;
    const hit = pulseAt(t, a, 14);
    const [x, y] = polar(c, c, mid, a);
    const col = hueAt(pal, a);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + Math.PI / 2);
    const u = 0.82 * k;
    ctx.beginPath();
    RUNES[RUNE_ORDER[i]](ctx, u);
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 2.2 * k;
    ctx.stroke();
    ctx.strokeStyle = rgba(mix(mix([70, 68, 84], col, 0.35), mix(col, pal.light, 0.5), hit), 0.7 + 0.3 * hit);
    ctx.lineWidth = 1 * k;
    ctx.stroke();
    ctx.restore();
    if (hit > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = hit;
      const s = 7 * k;
      ctx.drawImage(sprite(rgba(col), 32), x - s, y - s, s * 2, s * 2);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** A round-cut gem in a black setting on the ring at angle th, glowing by pulse (0..1). */
function gem(ctx, t, o, th, col, pulse, size) {
  const { c, k, R1, R2 } = o;
  const [x, y] = polar(c, c, (R1 + R2) / 2 + 0.5 * k, th);
  const s = size * k;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.3 + 0.7 * pulse;
  const gs = s * (2.6 + 1.8 * pulse);
  ctx.drawImage(sprite(rgba(col), 64), x - gs, y - gs, gs * 2, gs * 2);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(th - Math.PI / 2);
  // The setting: a black collar with a lit bevel and four claws.
  const sg = ctx.createLinearGradient(-s, -s, s, s);
  sg.addColorStop(0, '#8C8A9E');
  sg.addColorStop(0.45, '#23222B');
  sg.addColorStop(1, '#040405');
  ctx.beginPath();
  ctx.arc(0, 0, s * 1.42, 0, TAU);
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.lineWidth = 1.3 * k;
  ctx.strokeStyle = '#020203';
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(Math.PI / 4 + (i * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(s * 0.85, -s * 0.34);
    ctx.lineTo(s * 1.72, 0);
    ctx.lineTo(s * 0.85, s * 0.34);
    ctx.closePath();
    ctx.fillStyle = '#17161D';
    ctx.fill();
    ctx.lineWidth = 0.9 * k;
    ctx.strokeStyle = 'rgba(190,188,214,0.5)';
    ctx.stroke();
    ctx.restore();
  }
  // The stone: eight facets round a table.
  const light = mix(col, [255, 255, 255], 0.72);
  const dark = mix(col, [0, 0, 0], 0.72);
  const g = ctx.createLinearGradient(-s, -s, s, s);
  g.addColorStop(0, rgba(light));
  g.addColorStop(0.42, rgba(mix(col, [255, 255, 255], 0.12 + 0.2 * pulse)));
  g.addColorStop(1, rgba(dark));
  const oct = (r, turn = 0) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = turn + (i * TAU) / 8;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  };
  oct(s, TAU / 16);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1 * k;
  ctx.strokeStyle = rgba(mix(col, [0, 0, 0], 0.85));
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = TAU / 16 + (i * TAU) / 8;
    ctx.moveTo(Math.cos(a) * s, Math.sin(a) * s);
    ctx.lineTo(Math.cos(a) * s * 0.52, Math.sin(a) * s * 0.52);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 0.7 * k;
  ctx.stroke();
  oct(s * 0.52, TAU / 16);
  ctx.fillStyle = rgba(mix(col, [255, 255, 255], 0.2 + 0.32 * pulse), 0.9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.stroke();
  ctx.restore();
  // A glint on it, fixed to the light (upper left), not to the gem's turn.
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(x - s * 0.34, y - s * 0.4, s * 0.24, s * 0.12, -0.7, 0, TAU);
  ctx.fill();
  if (pulse > 0.7) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = ((pulse - 0.7) / 0.3) * 0.45;
    const fs = s * 1.3;
    ctx.drawImage(sprite('rgba(255,255,255,1)', 32), x - fs, y - fs, fs * 2, fs * 2);
  }
  ctx.restore();
}

/** The eye: a slit-pupilled eye in a horned sigil plate at the top of the ring, burning in the sin's colour. */
function eye(ctx, t, o) {
  const { c, k, R1, pal } = o;
  const col = hueNow(pal, t);
  const flare = 0.8 + 0.2 * wave(t, 2, 0.2);
  const narrow = 0.5 + 0.5 * wave(t, 1, 0.3);
  ctx.save();
  ctx.translate(c, c - R1 - 18.4 * k);
  ctx.scale(k * 1.25, k * 1.25);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.6 * flare;
  ctx.drawImage(sprite(rgba(col), 64), -44, -38, 88, 76);
  ctx.restore();
  // The plate: a pointed lozenge with a spike over the brow and two barbs.
  const plate = () => {
    ctx.beginPath();
    ctx.moveTo(-29, 1);
    ctx.quadraticCurveTo(-15, -6, -9, -14);
    ctx.lineTo(-5, -12.5);
    ctx.lineTo(0, -25);
    ctx.lineTo(5, -12.5);
    ctx.lineTo(9, -14);
    ctx.quadraticCurveTo(15, -6, 29, 1);
    ctx.quadraticCurveTo(14, 7, 6, 14.5);
    ctx.lineTo(0, 12.5);
    ctx.lineTo(-6, 14.5);
    ctx.quadraticCurveTo(-14, 7, -29, 1);
    ctx.closePath();
  };
  plate();
  const pg = ctx.createLinearGradient(-18, -22, 16, 16);
  pg.addColorStop(0, '#7C7A8E');
  pg.addColorStop(0.3, '#2B2A35');
  pg.addColorStop(0.7, '#0E0E13');
  pg.addColorStop(1, '#030304');
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#010102';
  ctx.stroke();
  // A lit bevel inside the plate's edge.
  ctx.save();
  plate();
  ctx.clip();
  ctx.translate(0.9, 1.1);
  plate();
  ctx.strokeStyle = 'rgba(214,212,236,0.5)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
  // The eye.
  const lids = () => {
    ctx.beginPath();
    ctx.moveTo(-20, 0.5);
    ctx.quadraticCurveTo(0, -15.5, 20, 0.5);
    ctx.quadraticCurveTo(0, 14.5, -20, 0.5);
    ctx.closePath();
  };
  lids();
  ctx.fillStyle = '#020203';
  ctx.fill();
  ctx.save();
  lids();
  ctx.clip();
  const ig = ctx.createRadialGradient(0, 0.5, 1, 0, 0.5, 15);
  ig.addColorStop(0, rgba(mix(col, [255, 255, 255], 0.85)));
  ig.addColorStop(0.3, rgba(mix(col, [255, 255, 255], 0.35)));
  ig.addColorStop(0.62, rgba(col));
  ig.addColorStop(0.86, rgba(mix(col, [0, 0, 0], 0.6)));
  ig.addColorStop(1, rgba(mix(col, [0, 0, 0], 0.9)));
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.arc(0, 0.5, 15, 0, TAU);
  ctx.fill();
  // The iris's fibres.
  ctx.strokeStyle = rgba(mix(col, [0, 0, 0], 0.7), 0.5);
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU;
    ctx.moveTo(Math.cos(a) * 4.5, 0.5 + Math.sin(a) * 4.5);
    ctx.lineTo(Math.cos(a) * 12.5, 0.5 + Math.sin(a) * 12.5);
  }
  ctx.stroke();
  // The pupil: a slit that narrows and widens once per loop.
  ctx.beginPath();
  ctx.ellipse(0, 0.5, 2 + 1.5 * narrow, 11.5, 0, 0, TAU);
  ctx.fillStyle = '#010102';
  ctx.fill();
  // The upper lid's shadow.
  const sh = ctx.createLinearGradient(0, -9, 0, 1);
  sh.addColorStop(0, 'rgba(0,0,0,0.7)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(-20, -12, 40, 14);
  ctx.restore();
  lids();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#010102';
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(-5.5, -3.4, 2.2, 1.3, -0.5, 0, TAU);
  ctx.fill();
  // It burns.
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.5 * flare;
  ctx.drawImage(sprite(rgba(mix(col, [255, 255, 255], 0.3)), 64), -20, -15, 40, 31);
  ctx.restore();
}

/** Wisps rising off the ring: slow, swaying, in the sin's colour. */
function wisps(ctx, t, o, f) {
  const { c, k, R1, pal } = o;
  const rnd = seeded(f.seed);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < f.count; i++) {
    const a = TAU * rnd();
    const r0 = R1 + (10 + rnd() * 34) * k;
    const phase = rnd();
    const age = lifeAt(t, 1 + Math.floor(rnd() * 2), phase);
    const [x0, y0] = polar(c, c, r0, a);
    const room = 1 - 0.5 * Math.max(0, -Math.sin(a));
    const x = x0 + Math.sin(TAU * (age * 1.5 + phase)) * 5 * k;
    const y = y0 - (14 + rnd() * 24) * k * age * room;
    const big = rnd() < 0.3;
    const s = (big ? 2.6 + rnd() * 1.6 : 0.9 + rnd() * 1.2) * k;
    const col = hueAt(pal, a);
    ctx.globalAlpha = Math.sin(Math.PI * age) * (big ? 0.5 : 0.55 + 0.45 * Math.sin(TAU * (age * 5 + phase)));
    const spr = sprite(rgba(big ? col : mix(col, pal.light, 0.6)), 32);
    // The big ones are stretched upward, like a lick of smoke; the small ones are sparks.
    ctx.drawImage(spr, x - s * 2.2, y - s * (big ? 5 : 3), s * 4.4, s * (big ? 10 : 6));
  }
  ctx.restore();
}
})();
