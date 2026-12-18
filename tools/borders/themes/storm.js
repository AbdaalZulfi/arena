// Storm: a dark gunmetal ring charged with electricity. Crystal-steel shards rise off its shoulders,
// lightning crawls along its outside and forks (each arc re-strikes somewhere else through the loop),
// a bright spark runs round the ring once per loop and charges the marks it passes, static crackles
// everywhere. A two-pronged conductor at the top holds a bolt sigil with an arc jumping over it.
// Cool hues only (cyan, violet, indigo), so the same border hue-shifted still works.

(() => {
const DEG = Math.PI / 180;
const PALE = '#CFFAFE';
const CYAN = '#22D3EE';
const VIOLET = '#7C3AED';

registerTheme({
  id: 'storm',
  name: 'Storm',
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

    backGlow(ctx, t, o);
    haze(ctx, t, o);
    shards(ctx, t, o);
    ring(ctx, t, o);
    studs(ctx, t, o);
    gem(ctx, t, { ...o, color: opts.gem ?? CYAN });
    emblem(ctx, t, o);
    creepers(ctx, t, o);
    lightning(ctx, t, o);
    spark(ctx, t, o);
    crackle(ctx, t, o);
    clearFace(ctx, c, c, R1, 0.5);
    fadeToEdge(ctx, 0.94);
  },
  /** Behind initials when there's no photo: a night storm. Cloud, rain, bolts down the sides. */
  inner(ctx, t) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    const k = S / 512;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R1, 0, TAU);
    ctx.clip();
    const g = ctx.createRadialGradient(c, c + R1 * 0.5, R1 * 0.1, c, c, R1 * 1.2);
    g.addColorStop(0, '#2B2670');
    g.addColorStop(0.45, '#1E1B4B');
    g.addColorStop(1, '#090818');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);

    // Cloud: slow violet and blue masses round the edge, breathing.
    ctx.globalCompositeOperation = 'lighter';
    const rnd = rng(41);
    const puffs = [sprite('rgba(124,58,237,1)', 64), sprite('rgba(40,110,220,1)', 64)];
    for (let i = 0; i < 16; i++) {
      const a = TAU * (i / 16 + rnd() * 0.04) + 0.25 * wave(t, 1, rnd());
      const r = R1 * (0.62 + rnd() * 0.3);
      const [x, y] = polar(c, c, r, a);
      const s = R1 * (0.42 + rnd() * 0.3);
      ctx.globalAlpha = 0.13 + 0.07 * wave(t, 1 + Math.floor(rnd() * 2), rnd());
      ctx.drawImage(puffs[i % 2], x - s, y - s, s * 2, s * 2);
    }

    // Sheet lightning inside the cloud: soft flashes round the rim, never in the middle.
    const flash = sprite('rgba(120,200,255,1)', 64);
    for (let i = 0; i < 6; i++) {
      const a = TAU * (i / 6 + rnd() * 0.1);
      const [x, y] = polar(c, c, R1 * 0.8, a);
      const s = R1 * (0.4 + rnd() * 0.2);
      const beat = Math.max(0, wave(t, 2 + Math.floor(rnd() * 3), rnd()));
      ctx.globalAlpha = Math.pow(beat, 8) * 0.5 + 0.05;
      ctx.drawImage(flash, x - s, y - s, s * 2, s * 2);
    }

    // Rain, slanting.
    ctx.strokeStyle = PALE;
    ctx.lineWidth = 1 * k;
    for (let i = 0; i < 70; i++) {
      const age = lifeAt(t, 2 + Math.floor(rnd() * 3), rnd());
      const x0 = c + (rnd() * 2.4 - 1.1) * R1;
      const y = c - R1 * 1.1 + age * R1 * 2.3;
      const x = x0 - age * R1 * 0.5;
      const len = (9 + rnd() * 12) * k;
      ctx.globalAlpha = 0.1 + rnd() * 0.14;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * 0.22, y + len);
      ctx.stroke();
    }

    // Bolts down the sides (the middle stays dark for the initials), each lighting its cloud.
    const strikes = [
      { N: 3, phase: 0.05, seed: 7100, side: -1 },
      { N: 2, phase: 0.55, seed: 7200, side: 1 },
      { N: 4, phase: 0.3, seed: 7300, side: 1 },
      { N: 3, phase: 0.7, seed: 7400, side: -1 },
      { N: 4, phase: 0.86, seed: 7500, side: -1 },
      { N: 3, phase: 0.38, seed: 7600, side: 1 },
    ];
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const s of strikes) {
      const x = t * s.N + s.phase + 1e-6;
      const slot = Math.floor(x) % s.N;
      const u = x - Math.floor(x);
      if (u > 0.42) continue;
      const sr = rng(s.seed + slot * 31);
      const px = c + s.side * R1 * (0.5 + sr() * 0.32);
      const top = c - Math.sqrt(Math.max(0, R1 * R1 - (px - c) * (px - c)));
      const len = R1 * (0.55 + sr() * 0.5);
      const sub = Math.floor(u * 12);
      const jr = rng(s.seed + slot * 31 + sub * 7 + 500);
      const pts = jag(sr, px, top - 4 * k, px + s.side * R1 * (sr() * 0.24 - 0.04), top + len, 0.22, 4).map(
        ([ax, ay]) => [ax + (jr() * 2 - 1) * 2 * k, ay + (jr() * 2 - 1) * 2 * k],
      );
      const a = (u < 0.06 ? 1 : (0.35 + 0.65 * jr()) * (1 - u / 0.42)) * 0.95;
      // The flash on the cloud.
      ctx.globalAlpha = a * 0.4;
      const fl = R1 * 0.75;
      ctx.drawImage(puffs[0], px - fl, top + len * 0.3 - fl, fl * 2, fl * 2);
      strokeBolt(ctx, pts, 1.5 * k, a, k);
      const at = pts[4 + Math.floor(sr() * 6)];
      const fork = jag(sr, at[0], at[1], at[0] + s.side * R1 * (0.1 + sr() * 0.16), at[1] + R1 * (0.14 + sr() * 0.2), 0.25, 3);
      strokeBolt(ctx, fork, 1 * k, a * 0.7, k);
    }

    // The ring's light on the rim.
    ctx.globalAlpha = 1;
    const rim = ctx.createRadialGradient(c, c, R1 * 0.74, c, c, R1);
    rim.addColorStop(0, 'rgba(34,211,238,0)');
    rim.addColorStop(1, `rgba(34,211,238,${0.2 + 0.06 * wave(t, 2)})`);
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, S, S);
    ctx.restore();
  },
});

/** A seeded random that is well mixed from its first number on (slots use neighbouring seeds). */
function rng(n) {
  const r = seeded((Math.imul(n + 1, 2654435761) >>> 0) || 1);
  r();
  r();
  return r;
}

/** A jagged line between two points: its middle knocked sideways, then each half's, and so on. */
function jag(rnd, x0, y0, x1, y1, rough, depth) {
  let pts = [[x0, y0], [x1, y1]];
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      const m = (rnd() * 2 - 1) * rough;
      const s = 0.35 + rnd() * 0.3;
      next.push([ax + (bx - ax) * s - (by - ay) * m, ay + (by - ay) * s + (bx - ax) * m], pts[i]);
    }
    pts = next;
  }
  return pts;
}

/** Lightning: a wide violet glow, a cyan body, a pale core. Expects 'lighter' compositing. */
function strokeBolt(ctx, pts, w, a, k) {
  if (a <= 0.01 || pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.shadowColor = VIOLET;
  ctx.shadowBlur = 12 * k;
  ctx.globalAlpha = a * 0.5;
  ctx.strokeStyle = VIOLET;
  ctx.lineWidth = w * 4.6;
  ctx.stroke();
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 7 * k;
  ctx.globalAlpha = a * 0.85;
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = w * 2;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  ctx.globalAlpha = a;
  ctx.strokeStyle = PALE;
  ctx.lineWidth = w * 0.9;
  ctx.stroke();
}

function backGlow(ctx, t, { c, R1 }) {
  const S = ctx.canvas.width;
  const pulse = 0.84 + 0.16 * wave(t, 2);
  const g = ctx.createRadialGradient(c, c, R1, c, c, c);
  g.addColorStop(0, 'rgba(34,211,238,0)');
  g.addColorStop(0.2, `rgba(34,211,238,${0.4 * pulse})`);
  g.addColorStop(0.46, `rgba(124,58,237,${0.36 * pulse})`);
  g.addColorStop(0.8, 'rgba(76,29,149,0.08)');
  g.addColorStop(1, 'rgba(30,27,75,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
}

/** Charged cloud hanging round the ring: soft violet and blue masses, breathing. */
function haze(ctx, t, { c, k, R2 }) {
  const rnd = rng(11);
  const puffs = [sprite('rgba(124,58,237,1)', 64), sprite('rgba(46,120,235,1)', 64)];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 22; i++) {
    const a = TAU * (i / 22 + rnd() * 0.03) + 0.06 * wave(t, 1, rnd());
    const r = R2 + (4 + rnd() * 12) * k;
    const s = (15 + rnd() * 11) * k;
    const [x, y] = polar(c, c, r, a);
    ctx.globalAlpha = 0.2 + 0.12 * wave(t, 1 + Math.floor(rnd() * 2), rnd());
    ctx.drawImage(puffs[i % 2], x - s, y - s, s * 2, s * 2);
  }
  ctx.restore();
}

/**
 * A crystal-steel shard: base at the origin, pointing along +x. Two faces (one lit, one in shade) either
 * side of a ridge that carries a line of charge.
 */
function shard(ctx, len, w, charge, k, back = false) {
  const top = ctx.createLinearGradient(0, 0, len, 0);
  top.addColorStop(0, '#0C0E22');
  top.addColorStop(0.3, back ? '#1C2249' : '#3A4A8C');
  top.addColorStop(0.72, back ? '#3D4F96' : '#8DB6F2');
  top.addColorStop(1, back ? '#86AEEA' : '#ECFBFF');
  ctx.beginPath();
  ctx.moveTo(0, -w / 2);
  ctx.lineTo(len * 0.32, -w * 0.5);
  ctx.lineTo(len, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fillStyle = top;
  ctx.fill();
  const low = ctx.createLinearGradient(0, 0, len, 0);
  low.addColorStop(0, '#04050F');
  low.addColorStop(0.55, back ? '#0E0F2A' : '#1B1E52');
  low.addColorStop(1, back ? '#2F2F80' : '#6D72D6');
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len, 0);
  ctx.lineTo(len * 0.3, w * 0.4);
  ctx.lineTo(0, w / 2);
  ctx.closePath();
  ctx.fillStyle = low;
  ctx.fill();
  // Outline, then the lit edge.
  ctx.beginPath();
  ctx.moveTo(0, -w / 2);
  ctx.lineTo(len * 0.32, -w * 0.5);
  ctx.lineTo(len, 0);
  ctx.lineTo(len * 0.3, w * 0.4);
  ctx.lineTo(0, w / 2);
  ctx.closePath();
  ctx.lineJoin = 'miter';
  ctx.lineWidth = 1.2 * k;
  ctx.strokeStyle = 'rgba(3,3,14,0.9)';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(len * 0.1, -w * 0.5 + 1.2 * k);
  ctx.lineTo(len * 0.32, -w * 0.5 + 1.2 * k);
  ctx.lineTo(len - 2 * k, -0.6 * k);
  ctx.strokeStyle = back ? 'rgba(150,200,255,0.4)' : 'rgba(207,250,254,0.8)';
  ctx.lineWidth = 0.9 * k;
  ctx.stroke();
  // A facet across the lit face.
  ctx.beginPath();
  ctx.moveTo(len * 0.32, -w * 0.5);
  ctx.lineTo(len * 0.24, 0);
  ctx.lineTo(len * 0.3, w * 0.4);
  ctx.strokeStyle = 'rgba(190,225,255,0.22)';
  ctx.lineWidth = 0.8 * k;
  ctx.stroke();
  if (back) return;
  // The charge along the ridge.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const rg = ctx.createLinearGradient(0, 0, len, 0);
  rg.addColorStop(0, 'rgba(34,211,238,0)');
  rg.addColorStop(0.5, `rgba(34,211,238,${0.5 + 0.45 * charge})`);
  rg.addColorStop(1, `rgba(207,250,254,${0.75 + 0.25 * charge})`);
  ctx.strokeStyle = rg;
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = (3 + 5 * charge) * k;
  ctx.lineWidth = (1 + 0.6 * charge) * k;
  ctx.beginPath();
  ctx.moveTo(len * 0.12, 0);
  ctx.lineTo(len, 0);
  ctx.stroke();
  ctx.restore();
}

/**
 * The shards on the left side (the right mirrors them): th where on the ring; they sweep along it toward
 * the top (down: toward the bottom), leaning out by lean degrees. Longest at the shoulders: wings.
 */
const SHARDS = [
  // Behind: darker, leaning out more, between the front ones.
  { th: 211, lean: 42, len: 23, w: 11, back: true },
  { th: 222, lean: 46, len: 30, w: 13, back: true },
  { th: 233, lean: 52, len: 36, w: 14, back: true },
  { th: 244, lean: 58, len: 36, w: 14, back: true },
  { th: 254, lean: 66, len: 27, w: 12, back: true },
  { th: 111, lean: 52, len: 25, w: 11, back: true, down: true },
  { th: 122, lean: 46, len: 19, w: 10, back: true, down: true },
  // In front.
  { th: 195, lean: 24, len: 19, w: 10 },
  { th: 206, lean: 27, len: 27, w: 12.5 },
  { th: 217, lean: 31, len: 35, w: 14.5 },
  { th: 228, lean: 36, len: 43, w: 16.5 },
  { th: 239, lean: 42, len: 48, w: 17.5 },
  { th: 249, lean: 49, len: 43, w: 16 },
  { th: 258, lean: 60, len: 29, w: 12 },
  { th: 129, lean: 27, len: 21, w: 11, down: true },
  { th: 118, lean: 32, len: 29, w: 13, down: true },
  { th: 106, lean: 40, len: 34, w: 13.5, down: true },
];
const shardDir = (s) => (s.down ? s.th - (90 - s.lean) : s.th + (90 - s.lean)) * DEG;

/** Where a shard's tip is (in canvas coordinates): lightning likes tips. */
function shardTip(o, s, side) {
  const [x, y] = polar(o.c, o.c, o.R2 - 6 * o.k, s.th * DEG);
  const tx = x + Math.cos(shardDir(s)) * s.len * o.k;
  const ty = y + Math.sin(shardDir(s)) * s.len * o.k;
  return [side < 0 ? o.c * 2 - tx : tx, ty];
}

function shards(ctx, t, o) {
  for (const side of [1, -1]) {
    ctx.save();
    if (side < 0) {
      ctx.translate(o.c * 2, 0);
      ctx.scale(-1, 1);
    }
    for (const [i, s] of SHARDS.entries()) {
      const [x, y] = polar(o.c, o.c, o.R2 - 6 * o.k, s.th * DEG);
      const charge = 0.5 + 0.5 * wave(t, 2, i * 0.13 + (side < 0 ? 0.5 : 0));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(shardDir(s));
      // The face turned away from the ring catches the light.
      if (s.down) ctx.scale(1, -1);
      shard(ctx, s.len * o.k, s.w * o.k, charge, o.k, s.back);
      ctx.restore();
    }
    ctx.restore();
  }
  // Tips glow.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = sprite('rgba(110,220,255,1)', 32);
  for (const side of [1, -1]) {
    for (const [i, s] of SHARDS.entries()) {
      if (s.back) continue;
      const [x, y] = shardTip(o, s, side);
      const r = (3 + s.len * 0.16) * o.k;
      ctx.globalAlpha = 0.45 + 0.3 * wave(t, 2, i * 0.13 + (side < 0 ? 0.5 : 0));
      ctx.drawImage(glow, x - r, y - r, r * 2, r * 2);
    }
  }
  ctx.restore();
}

/** Where the orbiting spark is: once round per loop, clockwise from the top. */
const sparkAngle = (t) => TAU * t - Math.PI / 2;

/** The ring: gunmetal in two bands, a live groove between them, marks the spark charges as it passes. */
function ring(ctx, t, o) {
  const { c, k, R1, R2 } = o;
  const band = (a, b) => {
    ctx.beginPath();
    ctx.arc(c, c, b, 0, TAU);
    ctx.arc(c, c, a, 0, TAU, true);
    ctx.closePath();
  };
  const Rm = R1 + (R2 - R1) * 0.34;
  const metal = (a, b, stops) => {
    const g = ctx.createRadialGradient(c, c, a, c, c, b);
    stops.forEach(([at, col]) => g.addColorStop(at, col));
    band(a, b);
    ctx.fillStyle = g;
    ctx.fill();
  };
  metal(Rm, R2, [[0, '#02030A'], [0.14, '#0B0D20'], [0.42, '#1C2242'], [0.55, '#3E4A7A'], [0.62, '#A9C2F2'], [0.69, '#343E6C'], [0.86, '#0D1024'], [1, '#020308']]);
  metal(R1, Rm, [[0, '#03030A'], [0.5, '#1E1B4B'], [1, '#07071A']]);
  ctx.save();
  band(R1, R2);
  ctx.clip();
  const lit = ctx.createConicGradient(-Math.PI * 0.75, c, c);
  lit.addColorStop(0, 'rgba(170,215,255,0.26)');
  lit.addColorStop(0.2, 'rgba(170,215,255,0)');
  lit.addColorStop(0.5, 'rgba(124,58,237,0.2)');
  lit.addColorStop(0.75, 'rgba(0,0,0,0.4)');
  lit.addColorStop(1, 'rgba(170,215,255,0.26)');
  ctx.fillStyle = lit;
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  // A sheen travels round opposite the spark.
  const sheen = ctx.createConicGradient(sparkAngle(t) + Math.PI, c, c);
  sheen.addColorStop(0, 'rgba(207,250,254,0)');
  sheen.addColorStop(0.03, 'rgba(207,250,254,0.8)');
  sheen.addColorStop(0.07, 'rgba(207,250,254,0)');
  sheen.addColorStop(1, 'rgba(207,250,254,0)');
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
  arc(R2 - 1.6 * k, 'rgba(190,225,255,0.6)', 1.3 * k);
  arc(Rm + 1.3 * k, 'rgba(170,200,255,0.4)', 1.1 * k);
  arc(Rm, 'rgba(0,0,0,0.85)', 1.6 * k);
  arc(R1 + 1.4 * k, 'rgba(160,190,255,0.35)', 1 * k);
  arc(R2 + 0.8 * k, 'rgba(0,0,6,0.85)', 1.8 * k);
  arc(R1 - 0.4 * k, 'rgba(0,0,6,0.9)', 1.6 * k);

  // The groove between the bands is live: a thin line of current, brighter where the spark is.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const live = ctx.createConicGradient(sparkAngle(t), c, c);
  live.addColorStop(0, 'rgba(207,250,254,0.95)');
  live.addColorStop(0.04, 'rgba(34,211,238,0.5)');
  live.addColorStop(0.5, `rgba(124,58,237,${0.4 + 0.1 * wave(t, 4)})`);
  live.addColorStop(0.8, 'rgba(34,211,238,0.5)');
  live.addColorStop(1, 'rgba(207,250,254,0.95)');
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 4 * k;
  arc(Rm, live, 1 * k);
  ctx.restore();

  // Slanted marks round the outer band; each one lights as the spark passes and fades behind it.
  const mid = (Rm + R2) / 2;
  const n = 64;
  const glow = sprite('rgba(60,200,255,1)', 32);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU - Math.PI / 2;
    const since = lifeAt(t, 1, -i / n); // how long since the spark passed, as a share of the loop
    const hit = Math.max(Math.exp(-since * 9), Math.exp(-(1 - since) * 60));
    const [x, y] = polar(c, c, mid, a);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-2.6 * k, 2.3 * k);
    ctx.lineTo(-0.6 * k, -2.3 * k);
    ctx.lineTo(2.6 * k, -2.3 * k);
    ctx.lineTo(0.6 * k, 2.3 * k);
    ctx.closePath();
    ctx.fillStyle = `rgba(${lerp(6, 207, hit) | 0},${lerp(8, 250, hit) | 0},${lerp(30, 254, hit) | 0},${0.85 + 0.15 * hit})`;
    ctx.fill();
    ctx.restore();
    if (hit > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = hit * 0.9;
      const s = 6 * k;
      ctx.drawImage(glow, x - s, y - s, s * 2, s * 2);
      ctx.restore();
    }
  }
}

/** Conductor studs set in the ring: a steel dome with a charged core. */
const STUDS = [0, 45, 135, 180, 225, 315];
function studs(ctx, t, o) {
  const { c, k, R1, R2 } = o;
  const r = (R1 + R2) / 2;
  for (const [i, deg] of STUDS.entries()) {
    const [x, y] = polar(c, c, r, deg * DEG);
    const s = 5.2 * k;
    const g = ctx.createRadialGradient(x - s * 0.35, y - s * 0.4, s * 0.1, x, y, s);
    g.addColorStop(0, '#DCEBFF');
    g.addColorStop(0.35, '#6C7AAE');
    g.addColorStop(1, '#0C0E22');
    ctx.beginPath();
    ctx.arc(x, y, s, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.3 * k;
    ctx.strokeStyle = '#02030A';
    ctx.stroke();
    const pulse = 0.5 + 0.5 * wave(t, 2, i / STUDS.length);
    ctx.beginPath();
    ctx.arc(x, y, s * 0.42, 0, TAU);
    ctx.fillStyle = `rgba(${lerp(34, 207, pulse) | 0},${lerp(211, 250, pulse) | 0},${lerp(238, 254, pulse) | 0},1)`;
    ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.45 + 0.4 * pulse;
    ctx.drawImage(sprite('rgba(34,211,238,1)', 32), x - s * 1.8, y - s * 1.8, s * 3.6, s * 3.6);
    ctx.restore();
  }
}

/** A point at height h over the ring's outer edge, u pixels along it from angle a0. */
function onRing(o, a0, dir, u, h) {
  return polar(o.c, o.c, o.R2 + h, a0 + (dir * u) / o.R2);
}

/**
 * An arc that leaves the ring, runs along its outside and lands on it again: jagged, arched, never
 * higher than maxH (the box is tight). Points are [u along the ring, h above it].
 */
function archedBolt(rnd, len, lift, maxH, k, rough = 0.17) {
  return jag(rnd, 0, 0, len, 0, rough, 4).map(([u, h]) => {
    const s = clamp01(u / len);
    const arch = lift * Math.pow(Math.sin(Math.PI * s), 0.5);
    return [u, Math.max(-3 * k, Math.min(maxH, arch - h))];
  });
}

/** The big arcs: each emitter strikes N times per loop, each strike somewhere else on the ring. */
const EMITTERS = [
  { N: 4, phase: 0.02, seed: 1100 },
  { N: 5, phase: 0.4, seed: 2200 },
  { N: 6, phase: 0.74, seed: 3300 },
  { N: 4, phase: 0.52, seed: 4400 },
  { N: 3, phase: 0.22, seed: 5500 },
  { N: 6, phase: 0.16, seed: 6600 },
  { N: 5, phase: 0.88, seed: 7700 },
];

function lightning(ctx, t, o) {
  const { k } = o;
  const maxH = 30 * k;
  const hit = sprite('rgba(150,235,255,1)', 32);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const e of EMITTERS) {
    const x = t * e.N + e.phase + 1e-6;
    const slot = Math.floor(x) % e.N;
    const u = x - Math.floor(x);
    const lasts = 0.62;
    if (u > lasts) continue;
    const rnd = rng(e.seed + slot * 31);
    // Anywhere but across the emblem at the top.
    const dir = rnd() < 0.5 ? 1 : -1;
    const len = (70 + rnd() * 80) * k;
    const span = len / o.R2;
    let a0 = (-90 + 20) * DEG + rnd() * (TAU - 40 * DEG - span);
    if (dir < 0) a0 += span;
    const lift = (11 + rnd() * 13) * k;
    const crawl = (14 + rnd() * 30) * k * u; // it creeps along the ring while it lasts
    const base = archedBolt(rnd, len, lift, maxH, k);
    // The shape shivers every couple of frames; the strike itself stays where it is.
    const sub = Math.floor(u * (40 / e.N));
    const jr = rng(e.seed + slot * 31 + sub * 7 + 900);
    const pts = base.map(([pu, ph], i) =>
      i === 0 || i === base.length - 1 ? [pu, ph] : [pu + (jr() * 2 - 1) * 2.2 * k, Math.min(maxH, ph + (jr() * 2 - 1) * 2.6 * k)],
    );
    const flick = u < 0.07 ? 1 : 0.5 + 0.5 * jr();
    const a = flick * (u < 0.42 ? 1 : 1 - (u - 0.42) / (lasts - 0.42));
    const w = (u < 0.07 ? 1.9 : 1.35) * k;
    const xy = pts.map(([pu, ph]) => onRing(o, a0, dir, pu + crawl, ph));
    strokeBolt(ctx, xy, w, a, k);
    // Forks: one flies off outward and dies, one drops back onto the ring.
    const forks = 1 + Math.floor(rnd() * 2);
    for (let f = 0; f < forks; f++) {
      const at = pts[3 + Math.floor(rnd() * (pts.length - 6))];
      const out = f === 0;
      const du = (rnd() * 2 - 1) * 22 * k;
      const h1 = out ? Math.min(maxH, at[1] + (7 + rnd() * 10) * k) : -2 * k;
      const fork = jag(jr, at[0], at[1], at[0] + du, h1, 0.26, 3);
      strokeBolt(ctx, fork.map(([pu, ph]) => onRing(o, a0, dir, pu + crawl, Math.min(maxH, ph))), w * 0.62, a * 0.8, k);
    }
    // Where it meets the metal.
    for (const p of [xy[0], xy[xy.length - 1]]) {
      const s = (7 + 4 * flick) * k;
      ctx.globalAlpha = a;
      ctx.drawImage(hit, p[0] - s, p[1] - s, s * 2, s * 2);
    }
  }
  ctx.restore();
}

/** Low, thin arcs hugging the ring's edge all the way round: the ring is never quiet. */
function creepers(ctx, t, o) {
  const { k } = o;
  const base = rng(321);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const N = 6 + Math.floor(base() * 6);
    const phase = base();
    const x = t * N + phase + 1e-6;
    const slot = Math.floor(x) % N;
    const u = x - Math.floor(x);
    if (u > 0.7) continue;
    const rnd = rng(9000 + i * 97 + slot * 13);
    const a0 = TAU * rnd();
    const len = (22 + rnd() * 30) * k;
    const sub = Math.floor(u * 4);
    const jr = rng(9000 + i * 97 + slot * 13 + sub * 5 + 77);
    const pts = archedBolt(jr, len, (3 + rnd() * 5) * k, 12 * k, k, 0.22);
    const a = (0.45 + 0.4 * jr()) * Math.sin(Math.PI * Math.min(1, u / 0.7));
    strokeBolt(ctx, pts.map(([pu, ph]) => onRing(o, a0, 1, pu, ph)), 0.8 * k, a, k);
  }
  ctx.restore();
}

/** The spark that runs round the ring: a hot head, a tail of charge, little arcs snapping off it. */
function spark(ctx, t, o) {
  const { c, k, R2 } = o;
  const A = sparkAngle(t);
  const r = R2 + 1 * k;
  const pale = sprite('rgba(207,250,254,1)', 64);
  const cyan = sprite('rgba(34,211,238,1)', 64);
  const violet = sprite('rgba(124,58,237,1)', 64);
  const frame = Math.floor(t * 48 + 1e-6) % 48;
  const jr = rng(4000 + frame);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // The tail.
  const n = 44;
  for (let j = n; j >= 1; j--) {
    const p = j / n;
    const [x, y] = polar(c, c, r + (jr() * 2 - 1) * 2.2 * k * p, A - p * 0.85);
    const s = lerp(9.5, 2.4, p) * k;
    ctx.globalAlpha = Math.pow(1 - p, 1.3) * 0.95;
    ctx.drawImage(p < 0.35 ? cyan : violet, x - s, y - s, s * 2, s * 2);
  }
  const [x, y] = polar(c, c, r, A);
  // Arcs snapping from the head to the ring ahead and out into the air.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a1 = A + (i === 0 ? 0.1 + jr() * 0.1 : (jr() * 2 - 1) * 0.12);
    const [x1, y1] = polar(c, c, r + (i === 0 ? -6 : 8 + jr() * 14) * k, a1);
    strokeBolt(ctx, jag(jr, x, y, x1, y1, 0.3, 3), 0.9 * k, 0.6 + 0.4 * jr(), k);
  }
  // The head: violet halo, cyan body, pale core, a four-point flare.
  const pulse = 0.9 + 0.1 * wave(t, 12);
  ctx.globalAlpha = 0.75;
  ctx.drawImage(violet, x - 26 * k, y - 26 * k, 52 * k, 52 * k);
  ctx.globalAlpha = 0.95;
  ctx.drawImage(cyan, x - 15 * k * pulse, y - 15 * k * pulse, 30 * k * pulse, 30 * k * pulse);
  ctx.globalAlpha = 1;
  ctx.drawImage(pale, x - 8 * k, y - 8 * k, 16 * k, 16 * k);
  ctx.translate(x, y);
  ctx.rotate(A + TAU * t);
  for (const [len, w] of [[22, 2.2], [13, 2.6]]) {
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = PALE;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    for (let q = 0; q < 4; q++) {
      const a = (q * TAU) / 4;
      ctx.lineTo(Math.cos(a) * len * k * pulse, Math.sin(a) * len * k * pulse);
      ctx.lineTo(Math.cos(a + TAU / 8) * w * k, Math.sin(a + TAU / 8) * w * k);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Static: tiny snaps of charge popping all round the ring. */
function crackle(ctx, t, o) {
  const { c, k, R1, R2 } = o;
  const base = rng(55);
  const dot = sprite('rgba(190,245,255,1)', 32);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const lives = 3 + Math.floor(base() * 5);
    const phase = base();
    const x = t * lives + phase + 1e-6;
    const cycle = Math.floor(x) % lives;
    const age = x - Math.floor(x);
    const lasts = 0.2;
    if (age > lasts) continue;
    const rnd = rng(12000 + i * 53 + cycle * 17);
    const a = TAU * rnd();
    const r0 = lerp(R1 + 3 * k, R2 + 24 * k, rnd());
    const [x0, y0] = polar(c, c, r0, a);
    const d = TAU * rnd();
    const len = (5 + rnd() * 7) * k;
    const fade = 1 - age / lasts;
    strokeBolt(ctx, jag(rnd, x0, y0, x0 + Math.cos(d) * len, y0 + Math.sin(d) * len, 0.4, 2), 0.7 * k, fade, k);
    const s = (3 + rnd() * 3) * k;
    ctx.globalAlpha = fade;
    ctx.drawImage(dot, x0 - s, y0 - s, s * 2, s * 2);
  }
  ctx.restore();
}

/**
 * The conductor at the top: two steel prongs curving up out of the ring, a bolt sigil on a plate between
 * them, and an arc that jumps from tip to tip, re-striking all the time.
 */
function emblem(ctx, t, o) {
  const { c, k, R1, R2 } = o;
  const ox = c;
  const oy = c - (R1 + R2) / 2;
  ctx.save();
  ctx.translate(ox, oy + 2 * k);
  ctx.scale(k * 1.12, k * 1.12);
  // Prongs.
  for (const side of [-1, 1]) {
    const g = ctx.createLinearGradient(side * 6, 0, side * 26, -20);
    g.addColorStop(0, '#10122A');
    g.addColorStop(0.45, '#5A6698');
    g.addColorStop(0.7, '#B4C8F0');
    g.addColorStop(1, '#262A55');
    ctx.beginPath();
    ctx.moveTo(side * 9, 6);
    ctx.bezierCurveTo(side * 18, 0, side * 22, -16, side * 13, -38);
    ctx.bezierCurveTo(side * 30, -20, side * 30, 0, side * 20, 8);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = '#02030A';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 22.5, 2);
    ctx.bezierCurveTo(side * 27.5, -8, side * 25, -24, side * 14.5, -35);
    ctx.strokeStyle = 'rgba(207,250,254,0.6)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  // The plate: a kite of dark steel with a bevel.
  const kite = (s) => {
    ctx.beginPath();
    ctx.moveTo(0, -29 * s - 1);
    ctx.lineTo(11.5 * s, -11);
    ctx.lineTo(0, 9 * s + 1 - 1);
    ctx.lineTo(-11.5 * s, -11);
    ctx.closePath();
  };
  const pg = ctx.createLinearGradient(-10, -28, 10, 8);
  pg.addColorStop(0, '#8C9CCB');
  pg.addColorStop(0.3, '#39406E');
  pg.addColorStop(1, '#0A0B1E');
  kite(1);
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#02030A';
  ctx.stroke();
  const ig = ctx.createLinearGradient(0, -24, 0, 6);
  ig.addColorStop(0, '#15163A');
  ig.addColorStop(1, '#2A1F6E');
  kite(0.7);
  ctx.fillStyle = ig;
  ctx.fill();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = 'rgba(160,200,255,0.55)';
  ctx.stroke();
  // The bolt sigil, burning.
  const pulse = 0.75 + 0.25 * wave(t, 4);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.7 * pulse;
  ctx.drawImage(sprite('rgba(34,211,238,1)', 64), -17, -27, 34, 34);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(3.2, -22);
  ctx.lineTo(-5, -9.5);
  ctx.lineTo(-0.6, -9.5);
  ctx.lineTo(-3.4, 1.5);
  ctx.lineTo(5.2, -12.6);
  ctx.lineTo(0.8, -12.6);
  ctx.closePath();
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 6 * k * pulse;
  ctx.fillStyle = PALE;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();

  // The arc between the prongs' tips.
  const N = 12;
  const x = t * N + 1e-6;
  const slot = Math.floor(x) % N;
  const sub = Math.floor((x - Math.floor(x)) * 4);
  const rnd = rng(31000 + slot * 41);
  const jr = rng(31000 + slot * 41 + sub * 3 + 9);
  const lift = (2 + rnd() * 4) * k;
  const tipY = oy + 2 * k - 37 * 1.12 * k;
  const tipX = 13 * 1.12 * k;
  const pts = jag(rnd, ox - tipX, tipY, ox + tipX, tipY, 0.22, 3).map(([px, py], i, all) => {
    const s = i / (all.length - 1);
    return [px + (jr() * 2 - 1) * 1.2 * k, py - lift * Math.sin(Math.PI * s) + (jr() * 2 - 1) * 1.2 * k];
  });
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  strokeBolt(ctx, pts, 1.1 * k, 0.65 + 0.35 * jr(), k);
  const tip = sprite('rgba(170,240,255,1)', 32);
  for (const side of [-1, 1]) {
    const s = (6 + 2 * jr()) * k;
    ctx.globalAlpha = 0.95;
    ctx.drawImage(tip, ox + side * tipX - s, tipY - s, s * 2, s * 2);
  }
  ctx.restore();
}

/** The card's gem, set in the ring at the bottom. */
function gem(ctx, t, o) {
  const { c, k, R1, R2, color } = o;
  const x = c;
  const y = c + (R1 + R2) / 2;
  const s = 5.4 * k;
  // Its setting: a dark steel kite behind it.
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.7);
  ctx.lineTo(s * 1.5, 0);
  ctx.lineTo(0, s * 1.9);
  ctx.lineTo(-s * 1.5, 0);
  ctx.closePath();
  const sg = ctx.createLinearGradient(-s, -s * 1.5, s, s * 1.5);
  sg.addColorStop(0, '#93A4D4');
  sg.addColorStop(0.4, '#2B3160');
  sg.addColorStop(1, '#070818');
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.lineWidth = 1.3 * k;
  ctx.strokeStyle = '#02030A';
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.55 + 0.25 * wave(t, 2);
  ctx.drawImage(sprite('rgba(34,211,238,1)', 64), x - s * 2.6, y - s * 2.6, s * 5.2, s * 5.2);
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
  g.addColorStop(0, '#ECFEFF');
  g.addColorStop(0.35, color);
  g.addColorStop(1, '#1E1B4B');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.2 * k;
  ctx.strokeStyle = '#02030A';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(0, s * 1.05);
  ctx.moveTo(-s * 0.8, 0);
  ctx.lineTo(s * 0.8, 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 0.8 * k;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.25, -s * 0.35, s * 0.18, s * 0.1, -0.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}
})();
