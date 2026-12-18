// Wild: the beast-king. A dark iron ring wrapped in a lion's mane of bone and ash fur that breathes and
// ripples, swept down both sides the way a mane falls. An iron beast mask roars at the top (violet eyes,
// bone fangs), sabre fangs hook over the ring beside it, three claws rake over it at each side like a
// paw's, a violet rage burns up through the fur and an amethyst sits at the bottom between two more
// claws. No gold anywhere: bone, ash, iron, amethyst.

(() => {
registerTheme({
  id: 'wild',
  name: 'Wild',
  seconds: 4,
  fps: 24,
  draw(ctx, t, opts = {}) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    // Designed on a 512 canvas (the face's radius 188, the margin 68); everything scales with the canvas.
    const k = S / 512;
    const R2 = R1 + 17 * k;
    const o = { S, c, k, R1, R2 };

    aura(ctx, t, o);
    mane(ctx, t, o, 0);
    // The rage burns between the layers of fur: the back fur is a silhouette against it, the front is lit.
    rage(ctx, t, o, { seed: 7, count: 340, r: [0, 24], rise: [12, 30], size: [5, 10], alpha: 0.9 });
    mane(ctx, t, o, 1);
    rootGlow(ctx, t, o);
    mane(ctx, t, o, 2);
    wisps(ctx, t, o);
    ring(ctx, t, o);
    claws(ctx, t, o);
    gem(ctx, t, { ...o, color: opts.gem ?? '#A855F7' });
    head(ctx, t, o);
    rage(ctx, t, o, { seed: 19, count: 170, r: [6, 30], rise: [8, 22], size: [3, 5.5], alpha: 0.8, hot: true });
    embers(ctx, t, { ...o, seed: 5, count: 56 });
    clearFace(ctx, c, c, R1, 0.5);
    fadeToEdge(ctx, 0.94);
  },
  /** Behind initials when there's no photo: a violet dusk, three claw slashes glowing through, embers. */
  inner(ctx, t) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    const k = S / 512;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R1, 0, TAU);
    ctx.clip();
    const g = ctx.createRadialGradient(c, c + R1 * 0.95, R1 * 0.1, c, c + R1 * 0.2, R1 * 1.3);
    g.addColorStop(0, '#4C1D95');
    g.addColorStop(0.4, '#22103F');
    g.addColorStop(1, '#09060F');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // Three claw slashes raked across the circle, breathing.
    const pulse = 0.5 + 0.5 * wave(t, 1);
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(-0.42);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = -1; i <= 1; i++) {
      const x = i * R1 * 0.34;
      const len = R1 * (i === 0 ? 1.5 : 1.28);
      const w = R1 * (i === 0 ? 0.075 : 0.06);
      const sg = ctx.createLinearGradient(x, -len / 2, x, len / 2);
      sg.addColorStop(0, 'rgba(168,85,247,0)');
      sg.addColorStop(0.35, `rgba(168,85,247,${0.26 + 0.12 * pulse})`);
      sg.addColorStop(0.7, `rgba(109,40,217,${0.2 + 0.1 * pulse})`);
      sg.addColorStop(1, 'rgba(109,40,217,0)');
      ctx.beginPath();
      ctx.moveTo(x + w * 0.2, -len / 2);
      ctx.quadraticCurveTo(x + w * 1.6, -len * 0.05, x + w * 0.2, len / 2);
      ctx.quadraticCurveTo(x - w * 1.2, len * 0.05, x + w * 0.2, -len / 2);
      ctx.fillStyle = sg;
      ctx.fill();
    }
    ctx.restore();
    // The rage glows up from below.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.34 + 0.14 * wave(t, 2);
    ctx.drawImage(sprite('rgba(168,85,247,1)', 64), c - R1, c + R1 * 0.35, R1 * 2, R1 * 1.3);
    const rnd = seeded(47);
    const spark = sprite('rgba(233,213,255,1)', 32);
    for (let i = 0; i < 44; i++) {
      const age = lifeAt(t, 1 + Math.floor(rnd() * 2), rnd());
      const x = c + (rnd() * 2 - 1) * R1 * 0.82 + Math.sin(TAU * (age + rnd())) * 6 * k;
      const y = c + R1 * 0.96 - age * R1 * (1.1 + rnd() * 0.7);
      const s = (1 + rnd() * 1.5) * k;
      ctx.globalAlpha = Math.sin(Math.PI * age) * 0.75;
      ctx.drawImage(spark, x - s * 3, y - s * 3, s * 6, s * 6);
    }
    // Dark toward the rim: the ring sits on it.
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const v = ctx.createRadialGradient(c, c, R1 * 0.55, c, c, R1);
    v.addColorStop(0, 'rgba(5,3,10,0)');
    v.addColorStop(1, 'rgba(5,3,10,0.7)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, S, S);
    ctx.restore();
  },
});

const DEG = Math.PI / 180;

let FIRE = null;
/** The rage's colours along a life: white, lavender, amethyst, deep violet, gone. */
function fireSprites() {
  if (FIRE) return FIRE;
  const stops = [
    [0, 252, 246, 255, 1],
    [0.12, 233, 213, 255, 1],
    [0.34, 178, 102, 250, 1],
    [0.6, 116, 46, 222, 1],
    [0.84, 62, 22, 140, 1],
    [1, 18, 8, 44, 1],
  ];
  FIRE = Array.from({ length: 24 }, (_, i) => sprite(ramp(stops, i / 23), 64));
  return FIRE;
}

function aura(ctx, t, { S, c, k, R1 }) {
  const pulse = 0.82 + 0.18 * wave(t, 2);
  const g = ctx.createRadialGradient(c, c - 8 * k, R1, c, c - 8 * k, c);
  g.addColorStop(0, 'rgba(168,85,247,0)');
  g.addColorStop(0.2, `rgba(150,70,240,${0.5 * pulse})`);
  g.addColorStop(0.6, `rgba(109,40,217,${0.22 * pulse})`);
  g.addColorStop(1, 'rgba(60,20,140,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
}

/**
 * A lock of fur: root at the origin (2w wide), growing along +x; its spine bends toward +y by bend (a
 * share of its length) and ripples by wavy. A tapering ribbon, dark at the root, pale at the tip, with
 * strands drawn along it.
 */
function lock(ctx, len, w, bend, wavy, cols, lw = 1) {
  const ty = bend * len;
  const N = 8;
  const cy = (s) => ty * s * s + wavy * len * Math.sin(Math.PI * 1.5 * s);
  const hw = (s) => w * Math.pow(1 - s, 0.8);
  const g = ctx.createLinearGradient(0, 0, len, ty);
  g.addColorStop(0, cols[0]);
  g.addColorStop(0.4, cols[1]);
  g.addColorStop(1, cols[2]);
  ctx.beginPath();
  ctx.moveTo(0, -w);
  for (let i = 1; i <= N; i++) ctx.lineTo((len * i) / N, cy(i / N) - hw(i / N));
  for (let i = N - 1; i >= 0; i--) ctx.lineTo((len * i) / N, cy(i / N) + hw(i / N));
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.8 * lw;
  ctx.strokeStyle = 'rgba(10,8,8,0.5)';
  ctx.stroke();
  const hair = (off, style, width) => {
    ctx.beginPath();
    ctx.moveTo(len * 0.06, off * w);
    for (let i = 1; i <= N; i++) ctx.lineTo((len * i) / N, cy(i / N) + off * hw(i / N));
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  // Strands, light and dark by turns: it is hair, not a blade.
  hair(-0.62, 'rgba(255,255,255,0.4)', 0.7 * lw);
  hair(-0.3, 'rgba(10,8,8,0.26)', 0.6 * lw);
  hair(0.02, 'rgba(255,255,255,0.22)', 0.6 * lw);
  hair(0.34, 'rgba(10,8,8,0.3)', 0.6 * lw);
  hair(0.64, 'rgba(10,8,8,0.22)', 0.7 * lw);
}

/** The mane's layers, back to front: long dark guard hair, the ash body, short bone fur at the ring. */
const LAYERS = [
  { n: 84, seed: 11, len: 1, w: 0.17, root: -2, cols: [['#0A0809', '#37313F', '#8F86A6'], ['#0A0809', '#44403C', '#A8A29E']] },
  { n: 96, seed: 23, len: 0.8, w: 0.18, root: -3, cols: [['#1C1917', '#78716C', '#E7E5E4'], ['#141110', '#57534E', '#A8A29E']] },
  { n: 112, seed: 37, len: 0.56, w: 0.2, root: -4, cols: [['#3B3632', '#B5AFAA', '#FAFAF9'], ['#292524', '#8A847E', '#D6D3D1']] },
];
const MANES = LAYERS.map((L) => {
  const rnd = seeded(L.seed);
  const tufts = [];
  for (let i = 0; i < L.n; i++) {
    tufts.push({
      th: ((i + rnd() * 0.9) / L.n) * TAU,
      jl: 0.58 + rnd() * 0.42,
      jb: rnd() * 2 - 1,
      jp: rnd(),
      ja: rnd() * 2 - 1,
      wv: (rnd() * 2 - 1) * 0.07,
      dark: rnd() < 0.3 ? 1 : 0,
      split: [0.55 + rnd() * 0.25, 0.5 + rnd() * 0.3],
    });
  }
  // Bottom first: fur falls, so the locks above lie over the ones below.
  tufts.sort((a, b) => Math.sin(b.th) - Math.sin(a.th));
  return tufts;
});

function mane(ctx, t, o, li) {
  const L = LAYERS[li];
  for (const f of MANES[li]) {
    // Swept toward the bottom on both sides (up at the top, straight down at the bottom); every lock
    // a little off its neighbours, so they cross like fur and not like a comb.
    const lean = 38 * DEG * Math.cos(f.th) + f.ja * 16 * DEG;
    // A breath travels round the mane; each lock sways on its own a little.
    const breathe = 1 + 0.1 * wave(t, 1, (2 * f.th) / TAU + li * 0.17);
    const reach = Math.min(56, 39 / Math.cos(lean));
    const len = reach * L.len * f.jl * breathe * o.k;
    const sway = 0.11 * wave(t, 1, (3 * f.th) / TAU + f.jp * 0.22 + li * 0.3) + 0.045 * wave(t, 2, f.jp);
    const bend = Math.cos(f.th) * 0.26 + f.jb * 0.14 + 0.06 * wave(t, 1, f.jp + 0.3);
    const wavy = f.wv * (1 + 0.5 * wave(t, 1, f.jp));
    const w = Math.max(2.6 * o.k, len * L.w);
    const cols = L.cols[f.dark];
    const [x, y] = polar(o.c, o.c, o.R2 + L.root * o.k, f.th);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(f.th + lean + sway);
    // Two thinner strands split off the lock, then the lock itself.
    for (const [j, sp] of f.split.entries()) {
      ctx.save();
      ctx.rotate((j ? 1 : -1) * (0.14 + 0.1 * f.jp));
      lock(ctx, len * sp, w * 0.62, bend * 1.3, -wavy, cols, o.k);
      ctx.restore();
    }
    lock(ctx, len, w, bend, wavy, cols, o.k);
    ctx.restore();
  }
}

/** Loose hairs over the mane: single pale strands, so its edge is soft like fur. */
const WISPS = (() => {
  const rnd = seeded(71);
  return Array.from({ length: 130 }, (_, i) => ({ th: ((i + rnd()) / 130) * TAU, jl: 0.5 + rnd() * 0.5, ja: rnd() * 2 - 1, jp: rnd(), jb: rnd() * 2 - 1, pale: rnd() }));
})();
function wisps(ctx, t, o) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const f of WISPS) {
    const lean = 38 * DEG * Math.cos(f.th) + f.ja * 20 * DEG;
    const reach = Math.min(54, 38 / Math.cos(lean));
    const len = reach * f.jl * (1 + 0.1 * wave(t, 1, (2 * f.th) / TAU + 0.4)) * o.k;
    const dir = f.th + lean + 0.12 * wave(t, 1, (3 * f.th) / TAU + f.jp * 0.3 + 0.2);
    const bend = (Math.cos(f.th) * 0.3 + f.jb * 0.2) * len;
    const [x, y] = polar(o.c, o.c, o.R2 - 2 * o.k, f.th);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(dir);
    const g = ctx.createLinearGradient(0, 0, len, bend);
    g.addColorStop(0, 'rgba(120,113,108,0)');
    g.addColorStop(0.35, `rgba(214,211,209,${0.35 + 0.3 * f.pale})`);
    g.addColorStop(1, `rgba(250,250,249,${0.55 + 0.35 * f.pale})`);
    ctx.beginPath();
    ctx.moveTo(len * 0.15, 0);
    ctx.quadraticCurveTo(len * 0.6, bend * 0.15, len, bend);
    ctx.strokeStyle = g;
    ctx.lineWidth = 0.9 * o.k;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}


/** The rage: violet fire born in the fur all round the ring, licking upward. */
function rage(ctx, t, o, f) {
  const fire = fireSprites();
  const rnd = seeded(f.seed);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < f.count; i++) {
    const th = rnd() * TAU;
    const lives = 2 + Math.floor(rnd() * 2);
    const age = lifeAt(t, lives, rnd());
    const [bx, by] = polar(o.c, o.c, o.R2 + lerp(f.r[0], f.r[1], rnd()) * o.k, th);
    // Less room to rise at the very top of the box.
    const room = 1 - 0.55 * Math.max(0, -Math.sin(th));
    const lift = lerp(f.rise[0], f.rise[1], rnd()) * o.k * room;
    const x = bx + Math.sin(TAU * (age * 2 + rnd())) * 3.5 * o.k * age;
    const y = by - lift * age;
    const size = lerp(f.size[0], f.size[1], rnd()) * o.k * lerp(1, 0.4, age);
    ctx.globalAlpha = Math.min(1, age * 25) * Math.pow(1 - age, 1.4) * f.alpha;
    const spr = fire[Math.min(23, Math.floor((f.hot ? age * 0.7 : 0.15 + age * 0.85) * 23))];
    ctx.drawImage(spr, x - size * 0.7, y - size * 1.5, size * 1.4, size * 3);
  }
  ctx.restore();
}

/** A violet light at the roots of the fur, pulsing round the ring. */
function rootGlow(ctx, t, o) {
  const glow = sprite('rgba(168,85,247,1)', 64);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const n = 40;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const [x, y] = polar(o.c, o.c, o.R2 + 5 * o.k, a);
    const s = 15 * o.k;
    ctx.globalAlpha = 0.2 + 0.1 * wave(t, 2, (3 * i) / n);
    ctx.drawImage(glow, x - s, y - s, s * 2, s * 2);
  }
  ctx.restore();
}

function embers(ctx, t, o) {
  const rnd = seeded(o.seed);
  const spark = sprite('rgba(237,220,255,1)', 32);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < o.count; i++) {
    const a = TAU * rnd();
    const r0 = o.R1 + (8 + rnd() * 34) * o.k;
    const lives = 1 + Math.floor(rnd() * 2);
    const phase = rnd();
    const age = lifeAt(t, lives, phase);
    const [x0, y0] = polar(o.c, o.c, r0, a);
    const x = x0 + Math.sin(TAU * (age * 1.5 + phase)) * 5 * o.k + Math.cos(a) * 8 * o.k * age;
    const y = y0 - (14 + rnd() * 28) * o.k * age;
    const s = (0.9 + rnd() * 1.3) * o.k;
    ctx.globalAlpha = Math.sin(Math.PI * age) * (0.6 + 0.4 * Math.sin(TAU * (age * 6 + phase)));
    ctx.drawImage(spark, x - s * 3, y - s * 3, s * 6, s * 6);
  }
  ctx.restore();
}

/** The ring: dark iron in two bands, an amethyst seam glowing at the face's edge, tooth marks a pulse runs through. */
function ring(ctx, t, o) {
  const { c, k, R1, R2 } = o;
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
  metal(Rm, R2, [[0, '#030304'], [0.2, '#0E0D12'], [0.46, '#201F28'], [0.58, '#413F4D'], [0.64, '#847F96'], [0.7, '#363440'], [0.86, '#0E0D12'], [1, '#030304']]);
  metal(R1, Rm, [[0, '#07040E'], [0.5, '#2C1556'], [1, '#0C0914']]);
  ctx.save();
  band(R1, R2);
  ctx.clip();
  // Light from the upper left, shade at the lower right.
  const lit = ctx.createConicGradient(-Math.PI * 0.75, c, c);
  lit.addColorStop(0, 'rgba(235,228,255,0.2)');
  lit.addColorStop(0.22, 'rgba(235,228,255,0)');
  lit.addColorStop(0.5, 'rgba(0,0,0,0.5)');
  lit.addColorStop(0.78, 'rgba(0,0,0,0)');
  lit.addColorStop(1, 'rgba(235,228,255,0.2)');
  ctx.fillStyle = lit;
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  // The sheen: once round per loop, with a fainter one opposite.
  const sheen = ctx.createConicGradient(TAU * t - Math.PI / 2, c, c);
  sheen.addColorStop(0, 'rgba(245,240,255,0)');
  sheen.addColorStop(0.028, 'rgba(245,240,255,0.9)');
  sheen.addColorStop(0.07, 'rgba(245,240,255,0)');
  sheen.addColorStop(0.5, 'rgba(200,170,255,0)');
  sheen.addColorStop(0.53, 'rgba(200,170,255,0.4)');
  sheen.addColorStop(0.57, 'rgba(200,170,255,0)');
  sheen.addColorStop(1, 'rgba(245,240,255,0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = sheen;
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  ctx.restore();
  const arc = (r, style, w) => {
    ctx.beginPath();
    ctx.arc(c, c, r, 0, TAU);
    ctx.strokeStyle = style;
    ctx.lineWidth = w;
    ctx.stroke();
  };
  arc(R2 - 1.6 * k, 'rgba(226,220,245,0.45)', 1.2 * k);
  arc(Rm + 1.2 * k, 'rgba(200,190,230,0.4)', 1.1 * k);
  arc(Rm, 'rgba(0,0,0,0.8)', 1.4 * k);
  arc(R2 + 0.8 * k, 'rgba(0,0,0,0.85)', 1.8 * k);
  arc(R1 - 0.4 * k, 'rgba(0,0,0,0.85)', 1.6 * k);
  // The amethyst seam, breathing.
  const seam = 0.6 + 0.3 * wave(t, 2);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  arc(R1 + 2.6 * k, `rgba(168,85,247,${0.5 * seam})`, 4 * k);
  arc(R1 + 2.6 * k, `rgba(233,213,255,${0.85 * seam})`, 1.1 * k);
  ctx.restore();
  // Tooth marks round the outer band; a pulse of rage runs round once per loop, against the sheen.
  const mid = (Rm + R2) / 2;
  const n = 54;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU - Math.PI / 2;
    const hit = Math.pow(Math.max(0, Math.cos(TAU * (-t - i / n + 0.5) )), 14);
    const [x, y] = polar(c, c, mid, a);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-2.3 * k, 3 * k);
    ctx.lineTo(0, -3.4 * k);
    ctx.lineTo(2.3 * k, 3 * k);
    ctx.quadraticCurveTo(0, 1.6 * k, -2.3 * k, 3 * k);
    ctx.fillStyle = `rgba(${lerp(18, 240, hit) | 0},${lerp(15, 215, hit) | 0},${lerp(26, 255, hit) | 0},${0.75 + 0.25 * hit})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(190,180,215,${0.28 * (1 - hit)})`;
    ctx.lineWidth = 0.7 * k;
    ctx.beginPath();
    ctx.moveTo(2.3 * k, 3 * k);
    ctx.lineTo(0, -3.4 * k);
    ctx.stroke();
    ctx.restore();
    if (hit > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = hit;
      const s = 7 * k;
      ctx.drawImage(sprite('rgba(168,85,247,1)', 32), x - s, y - s, s * 2, s * 2);
      ctx.restore();
    }
  }
}

/**
 * A fang or claw of bone: root at the origin (2w wide), along +x, hooking toward +y by hook (a share of
 * its length). Pale along its back, shaded in its hollow, an iron collar at the root.
 */
function fang(ctx, len, w, hook, lw = 1) {
  const ty = hook * len;
  ctx.beginPath();
  ctx.moveTo(0, -w);
  ctx.bezierCurveTo(len * 0.45, -w * 1.15, len * 0.86, ty * 0.45 - w * 0.5, len, ty);
  ctx.bezierCurveTo(len * 0.72, ty * 0.5 + w * 0.3, len * 0.4, w * 0.75 + ty * 0.1, 0, w);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -w, len * 0.3, w + ty * 0.6);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.35, '#EDEBE8');
  g.addColorStop(0.7, '#B9B3AD');
  g.addColorStop(1, '#6E6862');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.2 * lw;
  ctx.strokeStyle = '#141110';
  ctx.stroke();
  // The hollow's shade and the back's shine.
  ctx.beginPath();
  ctx.moveTo(len * 0.1, w * 0.55);
  ctx.quadraticCurveTo(len * 0.55, w * 0.5 + ty * 0.3, len * 0.94, ty * 0.96);
  ctx.strokeStyle = 'rgba(68,64,60,0.55)';
  ctx.lineWidth = Math.max(lw, w * 0.3);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(len * 0.12, -w * 0.55);
  ctx.quadraticCurveTo(len * 0.55, -w * 0.6 + ty * 0.2, len * 0.9, ty * 0.86);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = Math.max(0.8 * lw, w * 0.16);
  ctx.stroke();
  // The collar: iron, gripping the root.
  const cg = ctx.createLinearGradient(0, -w * 1.25, 0, w * 1.25);
  cg.addColorStop(0, '#8E8A9C');
  cg.addColorStop(0.45, '#3A3743');
  cg.addColorStop(1, '#0E0D12');
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -w * 1.2);
  ctx.lineTo(w * 0.55, -w * 1.12);
  ctx.quadraticCurveTo(w * 0.95, 0, w * 0.55, w * 1.12);
  ctx.lineTo(-w * 0.5, w * 1.2);
  ctx.quadraticCurveTo(-w * 0.1, 0, -w * 0.5, -w * 1.2);
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = '#07060A';
  ctx.stroke();
}

/** Sabre fangs hooking in over the ring beside the head, and two claws holding the gem at the bottom. */
function claws(ctx, t, o) {
  const { c, k, R1, R2 } = o;
  // at: degrees from the top, bottom or side; out: how far outside the ring the root sits. The fangs at
  // the top and bottom hook toward the middle; the claws at the sides all rake downward, like a paw's.
  const set = [
    { base: 270, at: 31, out: 17, w: 5.6, hook: 0.34 },
    { base: 270, at: 20.5, out: 15, w: 4.6, hook: 0.3 },
    { base: 90, at: 13.5, out: 15, w: 4.6, hook: 0.32 },
    { base: 0, at: -9.5, out: 13, w: 4.2, hook: 0.3, rake: true },
    { base: 0, at: 0, out: 17, w: 5, hook: 0.32, rake: true },
    { base: 0, at: 9.5, out: 14, w: 4.4, hook: 0.3, rake: true },
  ];
  const bite = 0.5 + 0.5 * wave(t, 1, 0.1);
  for (const f of set) {
    for (const side of [-1, 1]) {
      // The sides mirror left to right; the top and bottom mirror about the middle.
      const th = f.rake ? (side < 0 ? 180 - f.at : f.at) * DEG : (f.base + side * f.at) * DEG;
      const [x, y] = polar(c, c, R2 + f.out * k, th);
      const len = (f.out + 17 - 2.5) * k * 1.02;
      const toward = f.rake ? -side : side;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(th + Math.PI + toward * (0.1 + 0.03 * bite));
      ctx.scale(1, toward);
      fang(ctx, len, f.w * k, f.hook, k);
      ctx.restore();
    }
  }
}

/** The beast-king's iron mask at the top of the ring, roaring: violet eyes, bone fangs, a crest of fur. */
function head(ctx, t, o) {
  const { c, k, R1, R2 } = o;
  const roar = 0.5 + 0.5 * wave(t, 1, 0.1);
  const flare = 0.78 + 0.22 * wave(t, 3);
  ctx.save();
  ctx.translate(c, c - R1 - 7.4 * k);
  ctx.scale(k * 1.13, k * 1.13);
  const BONE = ['#44403C', '#A8A29E', '#F5F5F4'];
  const ASH = ['#1C1917', '#78716C', '#D6D3D1'];
  // The crest and cheek ruff behind the mask: bone locks fanned out, swaying.
  const ruff = [
    { x: 12, y: -6, a: 66, len: 20, cols: ASH },
    { x: 14, y: -10, a: 50, len: 27, cols: ASH },
    { x: 15, y: -14, a: 34, len: 33, cols: ASH },
    { x: 16, y: -19, a: 18, len: 36, cols: ASH },
    { x: 16, y: -24, a: 3, len: 35, cols: ASH },
    { x: 15, y: -29, a: -13, len: 30, cols: ASH },
    { x: 13, y: -33, a: -30, len: 22, cols: ASH },
    { x: 13, y: -8, a: 58, len: 16, cols: BONE },
    { x: 15, y: -12, a: 42, len: 21, cols: BONE },
    { x: 16, y: -17, a: 25, len: 25, cols: BONE },
    { x: 16.5, y: -22, a: 9, len: 27, cols: BONE },
    { x: 16, y: -27, a: -7, len: 25, cols: BONE },
    { x: 14.5, y: -31.5, a: -23, len: 20, cols: BONE },
    { x: 11, y: -35, a: -44, len: 12, cols: BONE },
    { x: 5, y: -38, a: -72, len: 6, cols: BONE },
  ];
  for (const side of [-1, 1]) {
    for (const [i, f] of ruff.entries()) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.translate(f.x, f.y);
      ctx.rotate(f.a * DEG + 0.07 * wave(t, 1, i * 0.13 + (side < 0 ? 0.5 : 0)));
      lock(ctx, f.len, f.len * 0.15, 0.2, 0.05 * (i % 2 ? 1 : -1), f.cols, 0.9);
      ctx.restore();
    }
  }
  const iron = (x0, y0, x1, y1, stops) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([at, col]) => g.addColorStop(at, col));
    return g;
  };
  // Ears.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(8, -37);
    ctx.quadraticCurveTo(15, -46.5, 19.5, -43.5);
    ctx.quadraticCurveTo(22, -38, 18, -30);
    ctx.closePath();
    ctx.fillStyle = iron(8, -46, 20, -30, [[0, '#8E8A9C'], [0.5, '#3A3743'], [1, '#121016']]);
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = '#07060A';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, -38);
    ctx.quadraticCurveTo(16, -44, 18.5, -41.5);
    ctx.quadraticCurveTo(19, -37, 16.5, -33);
    ctx.closePath();
    ctx.fillStyle = '#1B0B33';
    ctx.fill();
    ctx.restore();
  }
  // The mask.
  ctx.beginPath();
  ctx.moveTo(0, -41);
  ctx.bezierCurveTo(8, -42, 15, -39, 18, -31);
  ctx.bezierCurveTo(21, -25, 21, -17, 17, -9);
  ctx.bezierCurveTo(14, -3, 9, 4, 0, 6.5);
  ctx.bezierCurveTo(-9, 4, -14, -3, -17, -9);
  ctx.bezierCurveTo(-21, -17, -21, -25, -18, -31);
  ctx.bezierCurveTo(-15, -39, -8, -42, 0, -41);
  ctx.closePath();
  ctx.fillStyle = iron(-14, -42, 12, 8, [[0, '#9A96AA'], [0.28, '#5B5868'], [0.62, '#2B2933'], [1, '#0D0C11']]);
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#060509';
  ctx.stroke();
  // A lit bevel round the brow of the mask.
  ctx.beginPath();
  ctx.moveTo(-17, -30);
  ctx.bezierCurveTo(-14, -38, -8, -40.5, 0, -39.6);
  ctx.bezierCurveTo(8, -40.5, 14, -38, 17, -30);
  ctx.strokeStyle = 'rgba(230,224,248,0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Forehead plates: three ridges running back from the brow.
  ctx.strokeStyle = 'rgba(8,7,11,0.7)';
  ctx.lineWidth = 0.9;
  for (const x of [-7, 0, 7]) {
    ctx.beginPath();
    ctx.moveTo(x * 0.55, -27);
    ctx.quadraticCurveTo(x * 0.9, -34, x, -40);
    ctx.stroke();
  }
  // The muzzle's bridge.
  ctx.beginPath();
  ctx.moveTo(-3, -24);
  ctx.lineTo(3, -24);
  ctx.lineTo(5.5, -12);
  ctx.lineTo(-5.5, -12);
  ctx.closePath();
  ctx.fillStyle = iron(-5, -24, 5, -12, [[0, '#A7A3B6'], [0.5, '#5B5868'], [1, '#25232C']]);
  ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = 'rgba(6,5,9,0.85)';
  ctx.stroke();
  // Eyes: slits under heavy brows, burning violet.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.9 * flare;
    ctx.drawImage(sprite('rgba(178,102,250,1)', 64), -4, -37, 28, 28);
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(3.6, -19.6);
    ctx.lineTo(16, -27);
    ctx.quadraticCurveTo(13.5, -17.6, 3.6, -19.6);
    ctx.closePath();
    const eg = ctx.createLinearGradient(4, -20, 15, -25);
    eg.addColorStop(0, '#FFFFFF');
    eg.addColorStop(0.45, '#E9D5FF');
    eg.addColorStop(1, '#A855F7');
    ctx.fillStyle = eg;
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = '#12061F';
    ctx.stroke();
    // The brow: a heavy plate slanting down to the bridge.
    ctx.beginPath();
    ctx.moveTo(1.6, -25.5);
    ctx.lineTo(17.6, -33);
    ctx.lineTo(18.6, -28.2);
    ctx.lineTo(3.2, -19.8);
    ctx.closePath();
    ctx.fillStyle = iron(2, -31, 16, -22, [[0, '#C9C5D8'], [0.4, '#6F6B7E'], [1, '#1E1C25']]);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#060509';
    ctx.stroke();
    // Cheek plate line.
    ctx.beginPath();
    ctx.moveTo(18, -18);
    ctx.quadraticCurveTo(12, -12, 10.5, -6);
    ctx.strokeStyle = 'rgba(190,184,214,0.35)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  }
  // The nose.
  ctx.beginPath();
  ctx.moveTo(-5.6, -12.4);
  ctx.quadraticCurveTo(0, -14.2, 5.6, -12.4);
  ctx.lineTo(1.4, -7);
  ctx.lineTo(-1.4, -7);
  ctx.closePath();
  ctx.fillStyle = '#0A080E';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-4.4, -12.4);
  ctx.quadraticCurveTo(0, -13.6, 4.4, -12.4);
  ctx.strokeStyle = 'rgba(214,208,236,0.6)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // The roar: an open mouth, a violet light in the throat, bone fangs.
  const jaw = 4.4 + 1.2 * roar;
  ctx.beginPath();
  ctx.moveTo(-10.5, -5.4);
  ctx.quadraticCurveTo(-4, -8.6, 0, -6.8);
  ctx.quadraticCurveTo(4, -8.6, 10.5, -5.4);
  ctx.quadraticCurveTo(9, jaw - 1.5, 0, jaw);
  ctx.quadraticCurveTo(-9, jaw - 1.5, -10.5, -5.4);
  ctx.closePath();
  ctx.fillStyle = '#05030A';
  ctx.fill();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = '#060509';
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.55 + 0.35 * roar;
  ctx.drawImage(sprite('rgba(147,51,234,1)', 32), -9, -5, 18, 12);
  ctx.restore();
  const tooth = (x0, x1, y, tx, ty) => {
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.lineTo(tx, ty);
    ctx.closePath();
    ctx.fillStyle = iron(x0, y, tx, ty, [[0, '#D6D3D1'], [1, '#FFFFFF']]);
    ctx.fill();
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = '#141110';
    ctx.stroke();
  };
  for (const s of [-1, 1]) {
    tooth(s * 9.2, s * 5.6, -6.2, s * 7, 0.8 + 0.6 * roar);
    tooth(s * 4, s * 1.6, -7.4, s * 2.9, -4.2);
    tooth(s * 6, s * 3.4, jaw - 0.9, s * 4.5, jaw - 5.2);
  }
  ctx.restore();
  // Rage streaming up off the mask's crown.
  const fire = fireSprites();
  const rnd = seeded(61);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 60; i++) {
    const side = rnd() < 0.5 ? -1 : 1;
    const bx = c + side * lerp(4, 24, rnd()) * k;
    const by = c - R2 - lerp(12, 28, rnd()) * k;
    const age = lifeAt(t, 2 + Math.floor(rnd() * 2), rnd());
    const x = bx + Math.sin(TAU * (age * 2 + rnd())) * 2.5 * k * age;
    const y = by - lerp(5, 11, rnd()) * k * age;
    const s = lerp(2.5, 4.5, rnd()) * k * lerp(1, 0.4, age);
    ctx.globalAlpha = Math.min(1, age * 25) * Math.pow(1 - age, 1.4) * 0.8;
    ctx.drawImage(fire[Math.min(23, Math.floor(age * 23))], x - s * 0.7, y - s * 1.5, s * 1.4, s * 3);
  }
  ctx.restore();
}

/** The card's gem: an amethyst set in the bottom of the ring, held by the two lower claws. */
function gem(ctx, t, o) {
  const { c, k, R1, R2, color } = o;
  const x = c;
  const y = c + (R1 + R2) / 2;
  const s = 7 * k;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.55 + 0.25 * wave(t, 2);
  ctx.drawImage(sprite('rgba(168,85,247,1)', 64), x - s * 2.6, y - s * 2.6, s * 5.2, s * 5.2);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  // An iron setting.
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.45);
  ctx.lineTo(s * 1.25, 0);
  ctx.lineTo(0, s * 1.5);
  ctx.lineTo(-s * 1.25, 0);
  ctx.closePath();
  const sg = ctx.createLinearGradient(-s, -s, s, s);
  sg.addColorStop(0, '#A29DB3');
  sg.addColorStop(0.5, '#3A3743');
  sg.addColorStop(1, '#0B0A0F');
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.lineWidth = 1.2 * k;
  ctx.strokeStyle = '#050408';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.82, 0);
  ctx.lineTo(0, s * 1.05);
  ctx.lineTo(-s * 0.82, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(-s, -s, s, s);
  g.addColorStop(0, '#F5EDFF');
  g.addColorStop(0.38, color);
  g.addColorStop(1, '#2E1065');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1 * k;
  ctx.strokeStyle = '#12061F';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(0, s * 1.05);
  ctx.moveTo(-s * 0.82, 0);
  ctx.lineTo(s * 0.82, 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 0.8 * k;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.26, -s * 0.36, s * 0.2, s * 0.1, -0.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}
})();
