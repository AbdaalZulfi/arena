// Phoenix: the bird wraps the ring. Wings sweep up both sides, longest at the top, their tips burning;
// its head rises from the top of the ring in profile with a crest of flame; tail plumes curl off the
// bottom. Real fire (particles) pours off the wingtips and the crest; embers drift. Dark crimson metal ring.

(() => {
registerTheme({
  id: 'phoenix',
  name: 'Phoenix',
  seconds: 4,
  fps: 24,
  draw(ctx, t, opts = {}) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    // Designed on a 512 canvas (the face's radius 188, the margin 68); everything scales with the canvas.
    const k = S / 512;
    const R2 = R1 + 17 * k;
    const o = { c, k, R1, R2 };
    const fire = fireSprites();

    backGlow(ctx, t, o);
    // The plumage burns: a sheet of fire behind it, then the feathers, then brighter licks in front.
    mantleFire(ctx, t, fire, o, { seed: 3, count: 420, rise: [10, 26], size: [5, 9], lives: [2, 3] });
    for (const side of [1, -1]) mantle(ctx, t, o, side);
    tail(ctx, t, o);
    ring(ctx, t, o);
    gem(ctx, t, { ...o, color: opts.gem ?? '#E11D48' });
    emblem(ctx, t, o, fire);
    // Brighter, shorter licks in front, and heat along the top of the ring.
    mantleFire(ctx, t, fire, o, { seed: 9, count: 220, rise: [4, 12], size: [3, 5], lives: [3, 4], hot: true });
    embers(ctx, t, { ...o, seed: 5, count: 50 });
    clearFace(ctx, c, c, R1, 0.5);
    fadeToEdge(ctx, 0.94);
  },
  /** Behind initials when there's no photo: a deep ember glow, heat rising, sparks drifting up. */
  inner(ctx, t) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    const k = S / 512;
    const g = ctx.createRadialGradient(c, c + R1 * 0.9, R1 * 0.1, c, c + R1 * 0.2, R1 * 1.25);
    g.addColorStop(0, '#7A1A12');
    g.addColorStop(0.45, '#3A0A12');
    g.addColorStop(1, '#12040A');
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R1, 0, TAU);
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // A low fire glow breathing at the bottom.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.35 + 0.15 * wave(t, 2);
    const glow = sprite('rgba(255,110,40,1)', 64);
    ctx.drawImage(glow, c - R1, c + R1 * 0.35, R1 * 2, R1 * 1.3);
    // Sparks rising through it.
    const rnd = seeded(91);
    const spark = sprite('rgba(255,220,160,1)', 32);
    for (let i = 0; i < 46; i++) {
      const age = lifeAt(t, 1 + Math.floor(rnd() * 2), rnd());
      const x = c + (rnd() * 2 - 1) * R1 * 0.8 + Math.sin(TAU * (age + rnd())) * 6 * k;
      const y = c + R1 * 0.95 - age * R1 * (1.2 + rnd() * 0.6);
      const s = (1 + rnd() * 1.6) * k;
      ctx.globalAlpha = Math.sin(Math.PI * age) * 0.8;
      ctx.drawImage(spark, x - s * 3, y - s * 3, s * 6, s * 6);
    }
    ctx.restore();
  },
});

const DEG = Math.PI / 180;

let FIRE = null;
/** The fire's colours along a life: hot white, yellow, orange, red, smoke. */
function fireSprites() {
  if (FIRE) return FIRE;
  const stops = [
    [0, 255, 252, 236, 1],
    [0.1, 255, 232, 150, 1],
    [0.32, 255, 150, 50, 1],
    [0.58, 232, 58, 32, 1],
    [0.82, 130, 20, 26, 1],
    [1, 40, 6, 10, 1],
  ];
  FIRE = Array.from({ length: 24 }, (_, i) => sprite(ramp(stops, i / 23), 64));
  return FIRE;
}

function backGlow(ctx, t, { c, k, R1 }) {
  const S = ctx.canvas.width;
  const pulse = 0.85 + 0.15 * wave(t, 2);
  const g = ctx.createRadialGradient(c, c - 20 * k, R1, c, c - 20 * k, c);
  g.addColorStop(0, 'rgba(255,90,40,0)');
  g.addColorStop(0.22, `rgba(235,60,40,${0.5 * pulse})`);
  g.addColorStop(0.6, `rgba(170,24,40,${0.2 * pulse})`);
  g.addColorStop(1, 'rgba(120,10,30,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
}

/**
 * A feather: base at the origin, pointing along +x, its tip curled toward -y by bend (a share of its
 * length). Deep crimson at the base to a burning tip.
 */
function feather(ctx, len, w, hot = 0, bend = 0) {
  const tipY = -bend * len;
  const g = ctx.createLinearGradient(0, 0, len, tipY);
  g.addColorStop(0, '#250309');
  g.addColorStop(0.28, '#8A1230');
  g.addColorStop(0.58, '#DF3528');
  g.addColorStop(0.84, hot ? '#FFB653' : '#FF8136');
  g.addColorStop(1, hot ? '#FFF3D1' : '#FFC57E');
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.28, -w - bend * len * 0.05, len * 0.7, -w * 0.75 + tipY * 0.6, len, tipY);
  ctx.bezierCurveTo(len * 0.72, w * 0.45 + tipY * 0.55, len * 0.28, w * 0.7 + tipY * 0.05, 0, 0);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(22,0,4,0.7)';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.quadraticCurveTo(len * 0.55, tipY * 0.35 - w * 0.12, len * 0.95, tipY * 0.97);
  ctx.strokeStyle = 'rgba(255,214,170,0.5)';
  ctx.lineWidth = Math.max(0.8, w * 0.07);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(40,0,8,0.3)';
  ctx.lineWidth = 0.8;
  for (let b = 1; b <= 6; b++) {
    const x = (len * b) / 7.2;
    const y = (tipY * x) / len;
    ctx.beginPath();
    ctx.moveTo(x, y - w * 0.1);
    ctx.lineTo(x + len * 0.08, y - w * 0.68);
    ctx.stroke();
  }
}

/** A wing's rows of feathers. side 1: left; -1: right (mirrored). */
const ROWS = [
  { n: 10, from: 156, to: 256, R: 1, len: [16, 44], w: 0.2, bend: 0.3, hot: true },
  { n: 12, from: 146, to: 252, R: -1, len: [11, 30], w: 0.24, bend: 0.22 },
  { n: 18, from: 136, to: 250, R: -3, len: [7, 16], w: 0.3, bend: 0.1 },
];

/** Where a feather sits on the left wing and where it points (the right wing mirrors it). */
function placeFeather(t, o, row, j, side, ri) {
  const p = j / (row.n - 1);
  const th = lerp(row.from, row.to, p) * DEG;
  const len = lerp(row.len[0], row.len[1], Math.pow(p, 1.5)) * o.k;
  // Low feathers lie along the ring; high ones sweep up (270 is straight up).
  const base = lerp(th / DEG + 34, 262, Math.pow(p, 0.7)) * DEG;
  const flutter = 0.06 * wave(t, 1, (side < 0 ? 0.5 : 0) + p * 0.45 + ri * 0.12) * (0.25 + p);
  const [x, y] = polar(o.c, o.c, o.R2 + row.R * o.k, th);
  return { p, x, y, dir: base + flutter, len };
}

/** A point s of the way along a feather's shaft (it curls by bend), in canvas coordinates. */
function featherPoint(f, row, s, side, o) {
  const lx = s * f.len;
  const ly = -row.bend * f.len * s * s;
  let x = f.x + lx * Math.cos(f.dir) - ly * Math.sin(f.dir);
  const y = f.y + lx * Math.sin(f.dir) + ly * Math.cos(f.dir);
  if (side < 0) x = ctxWidth(o) - x;
  return [x, y];
}

/**
 * The wings on fire: particles born along the outer half of the long feathers (most near the tips),
 * brightest at birth, licking upward and fading through the fire's colours.
 */
function wingFire(ctx, t, fire, o, f) {
  const rnd = seeded(f.seed);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const side of [1, -1]) {
    for (const [ri, row] of ROWS.slice(0, 2).entries()) {
      for (let j = 0; j < row.n; j++) {
        const fe = placeFeather(t, o, row, j, side, ri);
        if (fe.p < (ri === 0 ? 0.25 : 0.55)) continue;
        const per = Math.round(f.per * (ri === 0 ? 1 : 0.45) * (0.5 + fe.p));
        for (let i = 0; i < per; i++) {
          const s = 1 - Math.pow(rnd(), 1.6) * 0.5;
          const [bx, by] = featherPoint(fe, row, s, side, o);
          const lives = f.lives[0] + Math.floor(rnd() * (f.lives[1] - f.lives[0] + 1));
          const age = lifeAt(t, lives, rnd());
          const lift = lerp(f.rise[0], f.rise[1], rnd()) * o.k * (0.6 + fe.p * 0.8);
          const x = bx + Math.sin(TAU * (age * 2 + rnd())) * 5 * o.k * age + side * -6 * o.k * age;
          const y = by - lift * age;
          const size = lerp(f.size[0], f.size[1], rnd()) * o.k * (0.6 + fe.p * 0.7) * lerp(1, 0.4, age);
          ctx.globalAlpha = Math.min(1, age * 25) * Math.pow(1 - age, 1.4);
          const spr = fire[Math.min(23, Math.floor((f.hot ? age * 0.7 : age) * 23))];
          ctx.drawImage(spr, x - size * 0.7, y - size * 1.5, size * 1.4, size * 3);
        }
      }
    }
  }
  ctx.restore();
}

const ctxWidth = (o) => o.c * 2;

function wing(ctx, t, o, side) {
  ctx.save();
  if (side < 0) {
    ctx.translate(ctxWidth(o), 0);
    ctx.scale(-1, 1);
  }
  for (const [ri, row] of ROWS.entries()) {
    for (let j = 0; j < row.n; j++) {
      const f = placeFeather(t, o, row, j, side, ri);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.dir);
      feather(ctx, f.len, f.len * row.w, row.hot && f.p > 0.5 ? 1 : 0, row.bend);
      ctx.restore();
    }
  }
  ctx.restore();
}

/**
 * The plumage: overlapping fire feathers laid along the outside of the ring, from the bottom up each
 * side to the head, flaring out into the wings near the top. side 1: left; -1: right (mirrored).
 */
const MANTLE = { n: 24, from: 100, to: 258 };
function mantleFeather(t, o, j, side) {
  const p = j / (MANTLE.n - 1);
  const th = lerp(MANTLE.from, MANTLE.to, p) * DEG;
  // Toward the top along the ring (th + 90°), leaning out more as it rises: the wings.
  const lean = lerp(14, 44, Math.pow(p, 1.6));
  const flutter = 0.05 * wave(t, 1, (side < 0 ? 0.5 : 0) + p * 0.6) * p;
  const len = lerp(30, 56, Math.pow(p, 1.3)) * o.k;
  const [x, y] = polar(o.c, o.c, o.R2 - 4 * o.k, th);
  return { p, x, y, dir: th + (90 - lean) * DEG + flutter, len, w: len * lerp(0.3, 0.22, p) };
}

function mantle(ctx, t, o, side) {
  ctx.save();
  if (side < 0) {
    ctx.translate(ctxWidth(o), 0);
    ctx.scale(-1, 1);
  }
  for (let j = 0; j < MANTLE.n; j++) {
    const f = mantleFeather(t, o, j, side);
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.dir);
    feather(ctx, f.len, f.w, f.p > 0.45 ? 1 : 0, -0.12);
    ctx.restore();
  }
  ctx.restore();
}

/** Fire along the plumage's outer edge, thicker toward the top: born on the feathers, licking upward. */
function mantleFire(ctx, t, fire, o, f) {
  const rnd = seeded(f.seed);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < f.count; i++) {
    const side = rnd() < 0.5 ? 1 : -1;
    const q = Math.pow(rnd(), 0.6); // more near the top
    const fe = mantleFeather(t, o, Math.min(MANTLE.n - 1, Math.floor(q * MANTLE.n)), side);
    const s = 0.55 + rnd() * 0.45;
    const lx = s * fe.len;
    const ly = 0.12 * fe.len * s * s - fe.w * 0.3 * rnd();
    let bx = fe.x + lx * Math.cos(fe.dir) - ly * Math.sin(fe.dir);
    const by = fe.y + lx * Math.sin(fe.dir) + ly * Math.cos(fe.dir);
    if (side < 0) bx = ctxWidth(o) - bx;
    const lives = f.lives[0] + Math.floor(rnd() * (f.lives[1] - f.lives[0] + 1));
    const age = lifeAt(t, lives, rnd());
    const lift = lerp(f.rise[0], f.rise[1], rnd()) * o.k * (0.5 + q * 0.7);
    const x = bx + Math.sin(TAU * (age * 2 + rnd())) * 3 * o.k * age;
    const y = by - lift * age;
    const size = lerp(f.size[0], f.size[1], rnd()) * o.k * (0.6 + q * 0.6) * lerp(1, 0.4, age);
    ctx.globalAlpha = Math.min(1, age * 25) * Math.pow(1 - age, 1.4);
    const spr = fire[Math.min(23, Math.floor((f.hot ? age * 0.7 : age) * 23))];
    ctx.drawImage(spr, x - size * 0.7, y - size * 1.5, size * 1.4, size * 3);
  }
  ctx.restore();
}

/** Tail plumes curling off the bottom of the ring. */
function tail(ctx, t, o) {
  const plumes = [
    { a: 62, len: 26, bend: 0.35 },
    { a: 118, len: 26, bend: -0.35 },
    { a: 76, len: 36, bend: 0.25 },
    { a: 104, len: 36, bend: -0.25 },
    { a: 90, len: 44, bend: 0.05 },
  ];
  const [x, y] = polar(o.c, o.c, o.R2 - 3 * o.k, 90 * DEG);
  for (const [i, p] of plumes.entries()) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.a * DEG + 0.07 * wave(t, 1, 0.2 + i * 0.21));
    feather(ctx, p.len * o.k, p.len * o.k * 0.2, 1, p.bend);
    ctx.restore();
  }
}

/**
 * The phoenix itself, heraldic: facing us at the top of the ring, wings spread up in a V and beating
 * slowly, a small crest, fire streaming off the wingtips.
 */
function emblem(ctx, t, o, fire) {
  const { c, k, R1, R2 } = o;
  const beat = wave(t, 1, 0.05);
  const ox = c;
  const oy = c - (R1 + R2) / 2;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(k, k);
  // Wings: five feathers a side, fanned from the shoulders, longest at the top.
  for (const side of [-1, 1]) {
    const fan = [{ a: 16, len: 44 }, { a: 32, len: 42 }, { a: 50, len: 36 }, { a: 68, len: 30 }, { a: 86, len: 24 }];
    for (const [i, f] of [...fan].reverse().entries()) {
      ctx.save();
      ctx.translate(side * 5, -10);
      ctx.rotate((-90 + side * (f.a + 5 * beat)) * DEG);
      // Mirror the curl so both wings curl outward.
      ctx.scale(1, side);
      feather(ctx, f.len, f.len * 0.24, i > 2 ? 1 : 0, 0.22);
      ctx.restore();
    }
  }
  // Body: a flame-shaped drop over the ring.
  const g = ctx.createLinearGradient(0, 8, 0, -30);
  g.addColorStop(0, '#4A0612');
  g.addColorStop(0.5, '#C42230');
  g.addColorStop(1, '#FF9A45');
  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.bezierCurveTo(-11, 2, -10, -16, -4, -24);
  ctx.quadraticCurveTo(0, -30, 4, -24);
  ctx.bezierCurveTo(10, -16, 11, 2, 0, 10);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#1C0207';
  ctx.stroke();
  // Head, crest and a glowing eye pair.
  ctx.beginPath();
  ctx.arc(0, -29, 5.5, 0, TAU);
  ctx.fillStyle = '#E0452E';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-2, -25);
  ctx.lineTo(0, -20);
  ctx.lineTo(2, -25);
  ctx.fillStyle = '#FFD08A';
  ctx.fill();
  for (const [i, a] of [-18, 0, 18].entries()) {
    ctx.save();
    ctx.translate(0, -33);
    ctx.rotate((-90 + a + 4 * wave(t, 2, i * 0.2)) * DEG);
    feather(ctx, i === 1 ? 17 : 13, 3, 1, a < 0 ? -0.2 : 0.2);
    ctx.restore();
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.85 + 0.15 * wave(t, 3);
  ctx.drawImage(sprite('rgba(255,230,140,1)', 32), -6, -33, 12, 8);
  ctx.restore();
  ctx.restore();
  // Fire off the wingtips.
  const rnd = seeded(61);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 120; i++) {
    const side = rnd() < 0.5 ? -1 : 1;
    const a = (-90 + side * lerp(14, 60, rnd()) + side * 5 * beat) * DEG;
    const r = lerp(26, 44, rnd()) * k;
    const bx = ox + side * 5 * k + Math.cos(a) * r;
    const by = oy - 10 * k + Math.sin(a) * r;
    const age = lifeAt(t, 2 + Math.floor(rnd() * 2), rnd());
    const x = bx + Math.sin(TAU * (age * 2 + rnd())) * 3 * k * age;
    const y = by - lerp(6, 16, rnd()) * k * age;
    const s = lerp(4, 7, rnd()) * k * lerp(1, 0.4, age);
    ctx.globalAlpha = Math.min(1, age * 25) * Math.pow(1 - age, 1.4);
    ctx.drawImage(fire[Math.min(23, Math.floor(age * 23))], x - s * 0.7, y - s * 1.5, s * 1.4, s * 3);
  }
  ctx.restore();
}

/** The head in profile, rising from the top of the ring, facing right, a crest of flame behind it. */
function head(ctx, t, o, fire) {
  const { c, k, R2 } = o;
  const bob = 2.5 * k * wave(t, 1, 0.1);
  ctx.save();
  ctx.translate(c, c - R2 + 6 * k);
  ctx.scale(k * 0.66, k * 0.66);
  ctx.translate(0, bob / k);
  // The crest: plumes streaming back over the head.
  const crest = [
    { x: -6, y: -74, a: 208, len: 58, bend: -0.28 },
    { x: -4, y: -78, a: 226, len: 72, bend: -0.24 },
    { x: -2, y: -80, a: 246, len: 62, bend: -0.2 },
  ];
  for (const [i, f] of crest.entries()) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.a * DEG + 0.06 * wave(t, 2, i * 0.2));
    feather(ctx, f.len, f.len * 0.2, 1, f.bend);
    ctx.restore();
  }
  // Neck and head, one shape.
  const g = ctx.createLinearGradient(0, 6, 0, -86);
  g.addColorStop(0, '#5A0716');
  g.addColorStop(0.5, '#C42230');
  g.addColorStop(1, '#FF8A3D');
  ctx.beginPath();
  ctx.moveTo(-20, 8);
  ctx.bezierCurveTo(-22, -24, -16, -52, -12, -66);
  ctx.bezierCurveTo(-8, -82, 10, -88, 20, -78);
  // Beak: hooked, pointing right.
  ctx.bezierCurveTo(28, -76, 40, -72, 46, -64);
  ctx.bezierCurveTo(38, -66, 30, -64, 24, -62);
  ctx.bezierCurveTo(16, -56, 14, -44, 16, -30);
  ctx.bezierCurveTo(18, -14, 20, -2, 22, 8);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#1C0207';
  ctx.stroke();
  // Neck feathers: overlapping scales down the front.
  ctx.strokeStyle = 'rgba(255,190,120,0.45)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const y = -50 + i * 9;
    ctx.beginPath();
    ctx.moveTo(-14, y);
    ctx.quadraticCurveTo(0, y + 6, 16, y - 2);
    ctx.stroke();
  }
  // The beak's edge and the eye, burning.
  ctx.beginPath();
  ctx.moveTo(24, -62);
  ctx.lineTo(44, -64);
  ctx.strokeStyle = 'rgba(30,0,6,0.8)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.8 + 0.2 * wave(t, 3);
  ctx.drawImage(sprite('rgba(255,220,120,1)', 32), 4, -80, 16, 16);
  ctx.restore();
  ctx.fillStyle = '#FFF6DA';
  ctx.beginPath();
  ctx.ellipse(12, -72, 3.2, 2.4, -0.3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#2A0408';
  ctx.beginPath();
  ctx.arc(13, -72, 1.2, 0, TAU);
  ctx.fill();
  ctx.restore();
  // Flame streaming off the crest.
  const rnd = seeded(77);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 70; i++) {
    const lives = 2 + Math.floor(rnd() * 2);
    const age = lifeAt(t, lives, rnd());
    const bx = c + (-14 - rnd() * 22) * k;
    const by = c - R2 + (-36 - rnd() * 14) * k + bob;
    const x = bx - 14 * k * age + Math.sin(TAU * (age * 2 + rnd())) * 3 * k;
    const y = by - (8 + rnd() * 12) * k * smooth(age);
    const s = (4 + rnd() * 5) * k * lerp(1, 0.35, age);
    ctx.globalAlpha = smooth(Math.min(1, age * 7)) * Math.pow(1 - age, 1.3);
    ctx.drawImage(fire[Math.min(23, Math.floor(age * 23))], x - s * 0.7, y - s * 1.5, s * 1.4, s * 3);
  }
  ctx.restore();
}

/** Low fire along an arc of the ring's outer edge (from..to: shares of a turn, 0.75 is the top). */
function arcFlames(ctx, t, fire, o, f) {
  const rnd = seeded(f.seed);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < f.count; i++) {
    const a = TAU * lerp(f.from, f.to, rnd());
    const lives = f.lives[0] + Math.floor(rnd() * (f.lives[1] - f.lives[0] + 1));
    const age = lifeAt(t, lives, rnd());
    const [bx, by] = polar(o.c, o.c, o.R2 - 2 * o.k, a);
    const x = bx + Math.sin(TAU * (age * 2 + rnd())) * 4 * o.k;
    const y = by - lerp(f.rise[0], f.rise[1], rnd()) * o.k * smooth(age);
    const s = lerp(f.size[0], f.size[1], rnd()) * o.k * lerp(1, 0.35, age);
    ctx.globalAlpha = smooth(Math.min(1, age * 7)) * Math.pow(1 - age, 1.3) * 0.8;
    ctx.drawImage(fire[Math.min(23, Math.floor(age * 23))], x - s * 0.7, y - s * 1.5, s * 1.4, s * 3);
  }
  ctx.restore();
}

function embers(ctx, t, o) {
  const rnd = seeded(o.seed);
  const spark = sprite('rgba(255,236,190,1)', 32);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < o.count; i++) {
    const a = TAU * rnd();
    const r0 = o.R1 + (6 + rnd() * 34) * o.k;
    const lives = 1 + Math.floor(rnd() * 2);
    const phase = rnd();
    const age = lifeAt(t, lives, phase);
    const [x0, y0] = polar(o.c, o.c, r0, a);
    const x = x0 + Math.sin(TAU * (age * 1.5 + phase)) * 5 * o.k + Math.cos(a) * 10 * o.k * age;
    const y = y0 - (16 + rnd() * 30) * o.k * age;
    const s = (1 + rnd() * 1.4) * o.k;
    ctx.globalAlpha = Math.sin(Math.PI * age) * (0.6 + 0.4 * Math.sin(TAU * (age * 6 + phase)));
    ctx.drawImage(spark, x - s * 3, y - s * 3, s * 6, s * 6);
  }
  ctx.restore();
}

/** The ring: dark crimson metal in two bands, a sheen travelling round, marks a pulse runs through. */
function ring(ctx, t, o) {
  const { c, k, R1, R2 } = o;
  const band = (a, b) => {
    ctx.beginPath();
    ctx.arc(c, c, b, 0, TAU);
    ctx.arc(c, c, a, 0, TAU, true);
    ctx.closePath();
  };
  const Rm = R1 + (R2 - R1) * 0.32; // the inner band's edge
  const metal = (a, b, stops) => {
    const g = ctx.createRadialGradient(c, c, a, c, c, b);
    stops.forEach(([at, col]) => g.addColorStop(at, col));
    band(a, b);
    ctx.fillStyle = g;
    ctx.fill();
  };
  // Outer band: crimson; inner band: darker, ridged.
  metal(Rm, R2, [[0, '#14030A'], [0.2, '#4A0915'], [0.5, '#9C1A2A'], [0.62, '#C8452E'], [0.82, '#4E0A14'], [1, '#120306']]);
  metal(R1, Rm, [[0, '#0B0205'], [0.5, '#3A0610'], [1, '#160307']]);
  ctx.save();
  band(R1, R2);
  ctx.clip();
  const lit = ctx.createConicGradient(-Math.PI * 0.75, c, c);
  lit.addColorStop(0, 'rgba(255,200,150,0.38)');
  lit.addColorStop(0.25, 'rgba(255,200,150,0)');
  lit.addColorStop(0.75, 'rgba(0,0,0,0.3)');
  lit.addColorStop(1, 'rgba(255,200,150,0.38)');
  ctx.fillStyle = lit;
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  const sheen = ctx.createConicGradient(TAU * t - Math.PI / 2, c, c);
  sheen.addColorStop(0, 'rgba(255,236,210,0)');
  sheen.addColorStop(0.025, 'rgba(255,236,210,0.85)');
  sheen.addColorStop(0.06, 'rgba(255,236,210,0)');
  sheen.addColorStop(1, 'rgba(255,236,210,0)');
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
  arc(R2 - 1.6 * k, 'rgba(255,180,130,0.6)', 1.4 * k);
  arc(Rm + 1.2 * k, 'rgba(255,170,120,0.45)', 1.2 * k);
  arc(Rm, 'rgba(0,0,0,0.75)', 1.4 * k);
  arc(R1 + 1.4 * k, 'rgba(255,190,150,0.35)', 1 * k);
  arc(R2 + 0.8 * k, 'rgba(0,0,0,0.8)', 1.8 * k);
  arc(R1 - 0.4 * k, 'rgba(0,0,0,0.85)', 1.6 * k);
  // Feather-shaped marks round the outer band; a pulse of light runs round once per loop.
  const mid = (Rm + R2) / 2;
  const n = 60;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU - Math.PI / 2;
    const hit = Math.pow(Math.max(0, Math.cos(TAU * (t - i / n))), 12);
    const [x, y] = polar(c, c, mid, a);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-3 * k, 0);
    ctx.quadraticCurveTo(0, -2.2 * k, 3 * k, 0);
    ctx.quadraticCurveTo(0, 1.1 * k, -3 * k, 0);
    ctx.fillStyle = `rgba(${lerp(110, 255, hit) | 0},${lerp(24, 214, hit) | 0},${lerp(28, 150, hit) | 0},${0.6 + 0.4 * hit})`;
    ctx.fill();
    ctx.restore();
    if (hit > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = hit;
      const s = 6 * k;
      ctx.drawImage(sprite('rgba(255,150,70,1)', 32), x - s, y - s, s * 2, s * 2);
      ctx.restore();
    }
  }
}

/** The card's gem, set in the ring under the head. */
function gem(ctx, t, o) {
  const { c, k, R1, R2, color } = o;
  const x = c;
  const y = c + (R1 + R2) / 2;
  const s = 5 * k;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.5 + 0.25 * wave(t, 2);
  ctx.drawImage(sprite('rgba(255,80,110,1)', 64), x - s * 2.4, y - s * 2.4, s * 4.8, s * 4.8);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.8, 0);
  ctx.lineTo(0, s * 1.05);
  ctx.lineTo(-s * 0.8, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(-s, -s, s, s);
  g.addColorStop(0, '#FFE4E6');
  g.addColorStop(0.35, color);
  g.addColorStop(1, '#4C0519');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.4 * k;
  ctx.strokeStyle = '#1A0207';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(0, s * 1.05);
  ctx.moveTo(-s * 0.8, 0);
  ctx.lineTo(s * 0.8, 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 0.8 * k;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.25, -s * 0.35, s * 0.18, s * 0.1, -0.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}
})();
