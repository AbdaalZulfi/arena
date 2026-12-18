// Bulwark: two borders from one set of metalwork.
//  - default, the shield wall: heavy steel-blue lames overlapping down both sides of the ring, riveted,
//    a heater shield between two smaller ones at the top, a hexagonal energy barrier shimmering just
//    outside, a sapphire glow, one specular sweep.
//  - variant 'belt', the title belt: a thick strap of studded black leather carrying ornate silver side
//    plates and a big main plate at the top (crossed swords on a medallion), ghost-white wisps rising
//    off it. Silver, white and ice; no gold.

(() => {
const DEG = Math.PI / 180;
/** The canvas angle of a point phi radians from the top, down the right (side 1) or left (side -1). */
const ang = (phi, side) => -Math.PI / 2 + side * phi;
/** A repeatable number in [0, 1) for a grid cell. */
const hash = (i, j) => {
  const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

registerTheme({
  id: 'bulwark',
  name: 'Bulwark',
  seconds: 4,
  fps: 24,
  draw(ctx, t, opts = {}) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    // Designed on a 512 canvas (the face's radius 188, the margin 68); everything scales with the canvas.
    const k = S / 512;
    const o = { S, c, k, R1 };
    if (opts.variant === 'belt') drawBelt(ctx, t, o, opts);
    else drawWall(ctx, t, o, opts);
    clearFace(ctx, c, c, R1, 0.5);
    fadeToEdge(ctx, 0.94);
  },
  /** Behind initials when there's no photo: the barrier's cells (wall) or rising mist under a light (belt). */
  inner(ctx, t, opts = {}) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    const k = S / 512;
    const belt = opts.variant === 'belt';
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R1, 0, TAU);
    ctx.clip();
    const g = ctx.createRadialGradient(c, c, 0, c, c, R1);
    if (belt) {
      g.addColorStop(0, '#080C16');
      g.addColorStop(0.6, '#0F172A');
      g.addColorStop(1, '#2A3548');
    } else {
      g.addColorStop(0, '#060B18');
      g.addColorStop(0.55, '#0C1836');
      g.addColorStop(1, '#1B3C92');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    ctx.globalCompositeOperation = 'lighter';
    if (belt) {
      // A pale light from above, and mist rising through it.
      const lamp = ctx.createRadialGradient(c, c - R1 * 1.1, R1 * 0.1, c, c - R1 * 1.1, R1 * 1.5);
      lamp.addColorStop(0, `rgba(226,232,240,${0.3 + 0.06 * wave(t, 1)})`);
      lamp.addColorStop(1, 'rgba(226,232,240,0)');
      ctx.fillStyle = lamp;
      ctx.fillRect(0, 0, S, S);
      const rnd = seeded(133);
      const mist = sprite('rgba(203,213,225,1)', 64);
      for (let i = 0; i < 60; i++) {
        const age = lifeAt(t, 1, rnd());
        const x = c + (rnd() * 2 - 1) * R1 * 0.95 + Math.sin(TAU * (age + rnd())) * 10 * k;
        const y = c + R1 * 1.05 - age * R1 * (0.9 + rnd() * 0.9);
        const s = lerp(18, 44, rnd()) * k * lerp(0.7, 1.3, age);
        ctx.globalAlpha = Math.sin(Math.PI * age) * 0.2;
        ctx.drawImage(mist, x - s, y - s * 1.4, s * 2, s * 2.8);
      }
      ctx.globalAlpha = 1;
    } else {
      // The barrier seen from inside: cells lighting in rings that travel outward.
      hexField(ctx, t, { c, k, h: 15 * k, rMin: 0, rMax: R1 + 20 * k }, (d) => 0.1 + 0.6 * smooth(clamp01(d / R1)), 2, R1 * 0.7);
      const low = ctx.createRadialGradient(c, c + R1, 0, c, c + R1, R1 * 1.1);
      low.addColorStop(0, `rgba(59,130,246,${0.4 + 0.1 * wave(t, 2)})`);
      low.addColorStop(1, 'rgba(59,130,246,0)');
      ctx.fillStyle = low;
      ctx.fillRect(0, 0, S, S);
    }
    ctx.globalCompositeOperation = 'source-over';
    // The middle stays dark for the initials.
    const dark = ctx.createRadialGradient(c, c, 0, c, c, R1 * 0.75);
    dark.addColorStop(0, 'rgba(4,8,18,0.82)');
    dark.addColorStop(0.6, 'rgba(4,8,18,0.5)');
    dark.addColorStop(1, 'rgba(4,8,18,0)');
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, S, S);
    ctx.restore();
  },
});

// ───────────────────────────── shared metalwork ─────────────────────────────

let LAYER = null;
/** A clean canvas the size of the border: the hardware is built on it, lit as one piece, then laid down. */
function layer(S) {
  if (!LAYER) LAYER = document.createElement('canvas');
  if (LAYER.width !== S) LAYER.width = LAYER.height = S;
  const g = LAYER.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.clearRect(0, 0, S, S);
  return g;
}

/** Lights everything on the layer: brighter top left, shaded bottom right, and one sheen round per loop. */
function lightLayer(g, t, { S, c }, strength = 1) {
  g.save();
  g.globalCompositeOperation = 'source-atop';
  const lit = g.createConicGradient(-Math.PI * 0.75, c, c);
  lit.addColorStop(0, `rgba(255,255,255,${0.2 * strength})`);
  lit.addColorStop(0.22, 'rgba(255,255,255,0)');
  lit.addColorStop(0.5, `rgba(0,2,12,${0.42 * strength})`);
  lit.addColorStop(0.78, 'rgba(255,255,255,0)');
  lit.addColorStop(1, `rgba(255,255,255,${0.2 * strength})`);
  g.fillStyle = lit;
  g.fillRect(0, 0, S, S);
  const sheen = g.createConicGradient(TAU * t - Math.PI / 2, c, c);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.012, 'rgba(255,255,255,0.25)');
  sheen.addColorStop(0.04, 'rgba(255,255,255,0.9)');
  sheen.addColorStop(0.058, 'rgba(255,255,255,0.3)');
  sheen.addColorStop(0.1, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sheen;
  g.fillRect(0, 0, S, S);
  g.restore();
}

/** Lays the lit hardware onto the border, with the shadow it casts on the glow behind it. */
function putLayer(ctx, { k }) {
  ctx.save();
  ctx.shadowColor = 'rgba(1,4,14,0.85)';
  ctx.shadowBlur = 7 * k;
  ctx.drawImage(LAYER, 0, 0);
  ctx.restore();
}

function stops(g, list) {
  list.forEach(([at, col]) => g.addColorStop(at, col));
  return g;
}

/** A domed rivet. */
function rivet(g, x, y, r) {
  g.beginPath();
  g.arc(x + r * 0.3, y + r * 0.35, r * 1.2, 0, TAU);
  g.fillStyle = 'rgba(0,0,0,0.5)';
  g.fill();
  const d = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  d.addColorStop(0, '#FFFFFF');
  d.addColorStop(0.3, '#E2ECF8');
  d.addColorStop(0.72, '#70839F');
  d.addColorStop(1, '#151E30');
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fillStyle = d;
  g.fill();
  g.lineWidth = Math.max(0.6, r * 0.26);
  g.strokeStyle = 'rgba(3,7,18,0.9)';
  g.stroke();
}

/** A cut gem (a tall hexagon, faceted) in a colour, glowing. */
function cutGem(ctx, t, x, y, s, color, glow, deep) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.55 + 0.25 * wave(t, 2);
  ctx.drawImage(sprite(glow, 64), x - s * 2.8, y - s * 2.8, s * 5.6, s * 5.6);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  const pts = [[0, -s * 1.2], [s * 0.9, -s * 0.5], [s * 0.9, s * 0.5], [0, s * 1.2], [-s * 0.9, s * 0.5], [-s * 0.9, -s * 0.5]];
  ctx.beginPath();
  pts.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px, py));
  ctx.closePath();
  const g = ctx.createLinearGradient(-s, -s, s, s);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.4, color);
  g.addColorStop(1, deep);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = s * 0.22;
  ctx.strokeStyle = '#040813';
  ctx.stroke();
  // The table and its facets.
  ctx.beginPath();
  pts.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px * 0.5, py * 0.5));
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fill();
  ctx.beginPath();
  for (const [px, py] of pts) {
    ctx.moveTo(px * 0.5, py * 0.5);
    ctx.lineTo(px, py);
  }
  ctx.lineWidth = s * 0.1;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.3, -s * 0.5, s * 0.22, s * 0.11, -0.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Motes of light drifting up round the ring. */
function motes(ctx, t, { c, k, R1 }, color, count, seed) {
  const rnd = seeded(seed);
  const mote = sprite(color, 32);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const a = TAU * rnd();
    const r0 = R1 + lerp(8, 46, rnd()) * k;
    const phase = rnd();
    const age = lifeAt(t, 1 + Math.floor(rnd() * 2), phase);
    const [x0, y0] = polar(c, c, r0, a);
    const x = x0 + Math.sin(TAU * (age * 1.5 + phase)) * 4 * k;
    const y = y0 - lerp(8, 22, rnd()) * k * age;
    const s = lerp(0.8, 2, rnd()) * k;
    ctx.globalAlpha = Math.sin(Math.PI * age) * (0.55 + 0.45 * Math.sin(TAU * (age * 5 + phase)));
    ctx.drawImage(mote, x - s * 3, y - s * 3, s * 6, s * 6);
  }
  ctx.restore();
}

// ───────────────────────────── the shield wall ─────────────────────────────

function drawWall(ctx, t, o, opts) {
  const { S, c, k, R1 } = o;
  const R2 = R1 + 23 * k;
  // Sapphire behind everything.
  const pulse = 0.85 + 0.15 * wave(t, 2);
  const glow = ctx.createRadialGradient(c, c, R1, c, c, c);
  glow.addColorStop(0, 'rgba(59,130,246,0)');
  glow.addColorStop(0.24, `rgba(59,130,246,${0.5 * pulse})`);
  glow.addColorStop(0.6, `rgba(29,78,216,${0.24 * pulse})`);
  glow.addColorStop(1, 'rgba(15,23,42,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, S, S);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  hexField(ctx, t, { c, k, h: 9.5 * k, rMin: R2 - 3 * k, rMax: R2 + 36 * k }, (d) => smooth(clamp01(1 - (d - R2 - 6 * k) / (28 * k))), 1, 40 * k);
  ctx.restore();

  const g = layer(S);
  lames(g, o, R2);
  keystone(g, o, R2);
  bezel(g, o);
  lightLayer(g, t, o);
  putLayer(ctx, o);

  cutGem(ctx, t, c, c + R1 + 12.5 * k, 5.2 * k, opts.gem ?? '#3B82F6', 'rgba(96,165,250,1)', '#172554');
  shields(ctx, t, o);
  motes(ctx, t, o, 'rgba(186,230,253,1)', 46, 17);
}

/**
 * The barrier: a honeycomb whose cells light as a wave runs round it (two crests, half a turn per loop),
 * as rings breathe outward, and on their own. fall(d): how strong a cell is at distance d from the centre.
 */
function hexField(ctx, t, f, fall, rings, ringGap) {
  const { c, k, h } = f;
  const dx = Math.sqrt(3) * h;
  const dy = 1.5 * h;
  const rows = Math.ceil(f.rMax / dy);
  const cols = Math.ceil(f.rMax / dx) + 1;
  ctx.lineWidth = 1 * k;
  ctx.lineJoin = 'round';
  for (let j = -rows; j <= rows; j++) {
    for (let i = -cols; i <= cols; i++) {
      const x = c + (i + (j & 1 ? 0.5 : 0)) * dx;
      const y = c + j * dy;
      const d = Math.hypot(x - c, y - c);
      if (d < f.rMin || d > f.rMax) continue;
      const strength = fall(d);
      if (strength <= 0.01) continue;
      const a = Math.atan2(y - c, x - c);
      const round = Math.pow(0.5 + 0.5 * Math.cos(2 * a - TAU * t), 3);
      const ring = Math.pow(0.5 + 0.5 * Math.cos(TAU * (rings * t - d / ringGap)), 2);
      const own = Math.pow(Math.sin(Math.PI * lifeAt(t, 1 + Math.floor(hash(i, j) * 2), hash(j, i + 7))), 8);
      const b = clamp01(0.7 * round * (0.35 + 0.65 * ring) + 0.25 * ring + 0.75 * own);
      ctx.beginPath();
      for (let v = 0; v < 6; v++) {
        const va = (v / 6) * TAU + Math.PI / 6;
        const px = x + Math.cos(va) * h * 0.93;
        const py = y + Math.sin(va) * h * 0.93;
        if (v) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(59,130,246,${(strength * (0.05 + 0.5 * b)).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(186,230,253,${(strength * (0.2 + 0.7 * b)).toFixed(3)})`;
      ctx.stroke();
    }
  }
}

const LAMES = 10;
const LAME_TOP = 12;
const LAME_BOTTOM = 171;

/** How far a lame's outer edge flares (design pixels), and how far its chevron points down the ring. */
const FLARE = 6.5;
const POINT = 3.2 * DEG;

/** One lame: from the face out past the ring, its lower edge a chevron, its outer edge flaring downward. */
function lamePath(g, { c, k, R1 }, R2, p0, p1, side) {
  g.beginPath();
  g.arc(c, c, R1 - k, ang(p0, side), ang(p1, side), side < 0);
  g.lineTo(...polar(c, c, (R1 + R2) / 2, ang(p1 + POINT, side)));
  g.lineTo(...polar(c, c, R2 + FLARE * k, ang(p1 + 0.5 * DEG, side)));
  for (let s = 1; s <= 10; s++) {
    const q = 1 - s / 10;
    g.lineTo(...polar(c, c, lerp(R2, R2 + FLARE * k, q * q), ang(lerp(p0, p1, q), side)));
  }
  g.closePath();
}

/** A chevron across a lame, parallel to its lower edge, at phi p. */
function chevron(g, { c, R1 }, R2, p, side, rIn, rOut) {
  g.beginPath();
  g.moveTo(...polar(c, c, rIn, ang(p, side)));
  g.lineTo(...polar(c, c, (R1 + R2) / 2, ang(p + POINT, side)));
  g.lineTo(...polar(c, c, rOut, ang(p + 0.5 * DEG, side)));
}

/** The lames, overlapping like armour: each one lies over the one below it, down both sides. */
function lames(g, o, R2) {
  const { S, c, k, R1 } = o;
  const span = (LAME_BOTTOM - LAME_TOP) / LAMES;
  const lap = 5;
  const steel = stops(g.createRadialGradient(c, c, R1, c, c, R2 + FLARE * k), [
    [0, '#050A16'],
    [0.1, '#16233F'],
    [0.3, '#22406F'],
    [0.46, '#3A66A6'],
    [0.54, '#A9CCF5'],
    [0.6, '#4273B8'],
    [0.78, '#1D3562'],
    [0.92, '#14223F'],
    [1, '#050A16'],
  ]);
  g.lineJoin = 'round';
  // The crown of the ring, under the shields: one plain plate the first lames come out from.
  g.beginPath();
  g.arc(c, c, R2 + 1 * k, ang(-(LAME_TOP + 3) * DEG, 1), ang((LAME_TOP + 3) * DEG, 1));
  g.arc(c, c, R1 - k, ang((LAME_TOP + 3) * DEG, 1), ang(-(LAME_TOP + 3) * DEG, 1), true);
  g.closePath();
  g.fillStyle = steel;
  g.fill();
  for (const side of [1, -1]) {
    for (let i = LAMES - 1; i >= 0; i--) {
      const p0 = (LAME_TOP + i * span - lap) * DEG;
      const p1 = (LAME_TOP + (i + 1) * span) * DEG;
      // Its shadow on the lame below.
      lamePath(g, o, R2, p0 + 3 * DEG, p1 + 3 * DEG, side);
      g.fillStyle = 'rgba(0,2,10,0.6)';
      g.fill();
      lamePath(g, o, R2, p0, p1, side);
      g.fillStyle = steel;
      g.fill();
      // Along its length: dark where it comes out from under the lame above, lighter toward its lip.
      g.save();
      g.clip();
      const from = side > 0 ? ang(p0, 1) : ang(p1 + POINT, -1);
      const turn = (p1 + POINT - p0) / TAU;
      const along = g.createConicGradient(from, c, c);
      const at = (q) => clamp01((side > 0 ? q : 1 - q) * turn);
      const shade = [[0, 'rgba(0,3,14,0.62)'], [0.3, 'rgba(0,3,14,0.5)'], [0.62, 'rgba(0,3,14,0)'], [0.8, 'rgba(224,242,254,0)'], [1, 'rgba(224,242,254,0.3)']];
      for (const [q, col] of side > 0 ? shade : [...shade].reverse()) along.addColorStop(at(q), col);
      g.fillStyle = along;
      g.fillRect(0, 0, S, S);
      g.restore();
      lamePath(g, o, R2, p0, p1, side);
      g.lineWidth = 1.8 * k;
      g.strokeStyle = '#020611';
      g.stroke();
      // A groove above the lip, and the lip itself catching the light.
      chevron(g, o, R2, p1 - 5.2 * DEG, side, R1 + 2 * k, R2 + 2.4 * k);
      g.lineWidth = 1.3 * k;
      g.strokeStyle = 'rgba(3,7,18,0.7)';
      g.stroke();
      chevron(g, o, R2, p1 - 4.6 * DEG, side, R1 + 2 * k, R2 + 2.8 * k);
      g.lineWidth = 0.8 * k;
      g.strokeStyle = 'rgba(224,242,254,0.4)';
      g.stroke();
      chevron(g, o, R2, p1 - 1 * DEG, side, R1 + 1.5 * k, R2 + (FLARE - 1.8) * k);
      g.lineWidth = 1.3 * k;
      g.strokeStyle = 'rgba(224,242,254,0.9)';
      g.stroke();
      // The outer edge, lit.
      g.beginPath();
      for (let s = 0; s <= 10; s++) {
        const q = s / 10;
        const pt = polar(c, c, lerp(R2, R2 + FLARE * k, q * q) - 1.6 * k, ang(lerp(p0 + lap * DEG, p1 - 0.6 * DEG, q), side));
        if (s) g.lineTo(...pt);
        else g.moveTo(...pt);
      }
      g.lineWidth = 1.1 * k;
      g.strokeStyle = 'rgba(147,197,253,0.75)';
      g.stroke();
      // Rivets on the lip.
      rivet(g, ...polar(c, c, R1 + 6.4 * k, ang(p1 - 2.3 * DEG, side)), 2 * k);
      rivet(g, ...polar(c, c, R2 + 0.2 * k, ang(p1 - 2.6 * DEG, side)), 2 * k);
    }
  }
}

/** The plate at the bottom that the two runs of lames meet under: it carries the gem. */
function keystone(g, o, R2) {
  const { c, k, R1 } = o;
  const y0 = c + R1 - k;
  g.beginPath();
  g.moveTo(c - 17 * k, y0 - 1.5 * k);
  g.lineTo(c - 20 * k, y0 + 19 * k);
  g.lineTo(c - 9 * k, y0 + 26 * k);
  g.lineTo(c, y0 + 33 * k);
  g.lineTo(c + 9 * k, y0 + 26 * k);
  g.lineTo(c + 20 * k, y0 + 19 * k);
  g.lineTo(c + 17 * k, y0 - 1.5 * k);
  g.closePath();
  g.save();
  g.shadowColor = 'rgba(0,2,10,0.8)';
  g.shadowBlur = 5 * k;
  g.fillStyle = stops(g.createLinearGradient(c - 20 * k, y0, c + 20 * k, y0 + 30 * k), [
    [0, '#D6EAFC'],
    [0.25, '#5E93E0'],
    [0.55, '#25407A'],
    [0.8, '#4B78C4'],
    [1, '#0B1326'],
  ]);
  g.fill();
  g.restore();
  g.lineJoin = 'round';
  g.lineWidth = 1.8 * k;
  g.strokeStyle = '#030712';
  g.stroke();
  // A sunk panel for the gem.
  g.beginPath();
  g.moveTo(c - 12 * k, y0 + 3 * k);
  g.lineTo(c - 14 * k, y0 + 16.5 * k);
  g.lineTo(c, y0 + 26.5 * k);
  g.lineTo(c + 14 * k, y0 + 16.5 * k);
  g.lineTo(c + 12 * k, y0 + 3 * k);
  g.closePath();
  g.fillStyle = stops(g.createLinearGradient(0, y0, 0, y0 + 28 * k), [[0, '#0B1326'], [1, '#1E3A8A']]);
  g.fill();
  g.lineWidth = 1 * k;
  g.strokeStyle = 'rgba(224,242,254,0.6)';
  g.stroke();
  rivet(g, c - 15.5 * k, y0 + 18 * k, 1.7 * k);
  rivet(g, c + 15.5 * k, y0 + 18 * k, 1.7 * k);
}

/** A bright lip of steel round the face, tying the lames together. */
function bezel(g, { c, k, R1 }) {
  const b = R1 + 3.2 * k;
  g.beginPath();
  g.arc(c, c, b, 0, TAU);
  g.arc(c, c, R1 - k, 0, TAU, true);
  g.closePath();
  g.fillStyle = stops(g.createRadialGradient(c, c, R1 - k, c, c, b), [
    [0, '#050A16'],
    [0.3, '#3F5F96'],
    [0.55, '#E0F2FE'],
    [0.78, '#60A5FA'],
    [1, '#0B1730'],
  ]);
  g.fill();
  g.beginPath();
  g.arc(c, c, b, 0, TAU);
  g.lineWidth = 1.3 * k;
  g.strokeStyle = 'rgba(2,6,18,0.9)';
  g.stroke();
}

/** A heater shield's outline: its point at the origin, w wide, h tall. */
function heater(ctx, w, h) {
  const x = w / 2;
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.quadraticCurveTo(-x * 0.5, -h * 0.9, -x, -h * 0.97);
  ctx.bezierCurveTo(-x * 1.06, -h * 0.58, -x * 0.74, -h * 0.22, 0, 0);
  ctx.bezierCurveTo(x * 0.74, -h * 0.22, x * 1.06, -h * 0.58, x, -h * 0.97);
  ctx.quadraticCurveTo(x * 0.5, -h * 0.9, 0, -h);
  ctx.closePath();
}

/** A shield: a steel rim, a sapphire field creased down the middle, a boss; shine in [0, 1) sweeps it. */
function shield(ctx, w, h, shine, boss) {
  heater(ctx, w, h);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#030712';
  ctx.stroke();
  ctx.fillStyle = stops(ctx.createLinearGradient(-w / 2, -h, w / 2, 0), [
    [0, '#F0F9FF'],
    [0.22, '#93C5FD'],
    [0.45, '#3B5E9E'],
    [0.62, '#BFDBFE'],
    [0.82, '#3B5E9E'],
    [1, '#131F3D'],
  ]);
  ctx.fill();
  // The field, set in.
  ctx.save();
  ctx.translate(0, -h * 0.56);
  ctx.scale(0.76, 0.78);
  ctx.translate(0, h * 0.56);
  heater(ctx, w, h);
  ctx.fillStyle = stops(ctx.createLinearGradient(0, -h, 0, 0), [[0, '#4F8EF7'], [0.45, '#1D4ED8'], [1, '#111C4E']]);
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#030712';
  ctx.stroke();
  ctx.clip();
  // Creased: the left face catches the light, the right falls away.
  ctx.fillStyle = 'rgba(191,219,254,0.2)';
  ctx.fillRect(-w, -h * 1.1, w, h * 1.2);
  ctx.fillStyle = 'rgba(2,6,23,0.3)';
  ctx.fillRect(0, -h * 1.1, w, h * 1.2);
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.lineTo(0, 0);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(224,242,254,0.7)';
  ctx.stroke();
  // A chevron across the field.
  if (boss) {
  ctx.beginPath();
  ctx.moveTo(-w * 0.6, -h * 0.34);
  ctx.lineTo(0, -h * 0.62);
  ctx.lineTo(w * 0.6, -h * 0.34);
  ctx.lineWidth = h * 0.11;
  ctx.strokeStyle = '#030712';
  ctx.stroke();
  ctx.lineWidth = h * 0.065;
  ctx.strokeStyle = stops(ctx.createLinearGradient(-w / 2, 0, w / 2, 0), [[0, '#F8FAFC'], [0.5, '#CBD5E1'], [1, '#64748B']]);
  ctx.stroke();
  }
  // The shine.
  if (shine >= 0 && shine < 1) {
    const sx = lerp(-w * 1.2, w * 1.2, shine);
    const sg = ctx.createLinearGradient(sx - w * 0.3, 0, sx + w * 0.3, h * 0.25);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.5, 'rgba(255,255,255,0.75)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(-w, -h * 1.1, w * 2, h * 1.2);
  }
  ctx.restore();
  if (boss) {
    rivet(ctx, 0, -h * 0.8, w * 0.07);
    rivet(ctx, -w * 0.39, -h * 0.84, w * 0.045);
    rivet(ctx, w * 0.39, -h * 0.84, w * 0.045);
    rivet(ctx, 0, -h * 0.1, w * 0.04);
  } else {
    rivet(ctx, 0, -h * 0.56, w * 0.1);
    rivet(ctx, 0, -h * 0.12, w * 0.05);
  }
}

/** The emblem: a shield at the top of the ring, a smaller one locked in on each side of it. */
function shields(ctx, t, o) {
  const { c, k, R1 } = o;
  // The shine crosses as the ring's sheen passes the top.
  const shine = lifeAt(t, 1, 0.1) / 0.24;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(side * 18 * DEG);
    ctx.translate(0, -R1 - 4 * k);
    ctx.rotate(side * 5 * DEG);
    ctx.scale(k, k);
    ctx.shadowColor = 'rgba(0,2,10,0.8)';
    ctx.shadowBlur = 5 * k;
    shield(ctx, 34, 41, shine - side * 0.25, false);
    ctx.restore();
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.5 + 0.15 * wave(t, 2);
  const gs = 44 * k;
  ctx.drawImage(sprite('rgba(59,130,246,1)', 64), c - gs, c - R1 - 26 * k - gs, gs * 2, gs * 2);
  ctx.restore();
  ctx.save();
  ctx.translate(c, c - R1 - 1 * k);
  ctx.scale(k, k);
  ctx.shadowColor = 'rgba(0,2,10,0.85)';
  ctx.shadowBlur = 6 * k;
  shield(ctx, 56, 52.5, shine, true);
  ctx.restore();
}

// ───────────────────────────── the title belt ─────────────────────────────

let GHOST = null;
/** A wisp's colours along its life: white, ice, slate, gone. */
function ghostSprites() {
  if (GHOST) return GHOST;
  const ramp_ = [
    [0, 255, 255, 255, 1],
    [0.25, 226, 236, 248, 1],
    [0.6, 148, 163, 184, 1],
    [1, 51, 65, 85, 1],
  ];
  GHOST = Array.from({ length: 16 }, (_, i) => sprite(ramp(ramp_, i / 15), 64));
  return GHOST;
}

function drawBelt(ctx, t, o, opts) {
  const { S, c, k, R1 } = o;
  // A pale, cold light behind it, breathing.
  const pulse = 0.82 + 0.18 * wave(t, 1);
  const glow = ctx.createRadialGradient(c, c - 10 * k, R1, c, c - 10 * k, c);
  glow.addColorStop(0, 'rgba(226,232,240,0)');
  glow.addColorStop(0.2, `rgba(236,242,250,${0.62 * pulse})`);
  glow.addColorStop(0.55, `rgba(160,176,198,${0.26 * pulse})`);
  glow.addColorStop(1, 'rgba(100,116,139,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, S, S);
  wisps(ctx, t, o, { seed: 5, count: 300, rise: [12, 30], size: [5, 9], alpha: 0.5 });

  const g = layer(S);
  strap(g, o);
  for (const side of [1, -1]) {
    sidePlate(g, o, side, 60, 13, 1);
    sidePlate(g, o, side, 104, 11, 0.86);
    sidePlate(g, o, side, 143, 9, 0.7);
    wing(g, o, side);
  }
  endPlate(g, o);
  medallion(g, o);
  lightLayer(g, t, o, 0.6);
  // Its ghost: the same belt, blurred and a little larger, breathing behind it.
  ctx.save();
  const grow = 1.04 + 0.014 * wave(t, 1, 0.25);
  ctx.translate(c, c);
  ctx.scale(grow, grow);
  ctx.translate(-c, -c);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.3 + 0.1 * wave(t, 1);
  ctx.filter = `blur(${(2.5 * k).toFixed(2)}px)`;
  ctx.drawImage(LAYER, 0, 0);
  ctx.restore();
  putLayer(ctx, o);

  // Gems: one in each side plate, the card's own at the bottom.
  for (const side of [1, -1]) {
    for (const [phi, s] of [[60, 4.2], [104, 3.6], [143, 3]]) {
      const [x, y] = polar(c, c, R1 + 15.5 * k, ang(phi * DEG, side));
      cutGem(ctx, t, x, y, s * k, '#E0F2FE', 'rgba(226,240,255,1)', '#64748B');
    }
  }
  cutGem(ctx, t, c, c + R1 + 13 * k, 5 * k, opts.gem ?? '#E2E8F0', 'rgba(241,245,249,1)', '#475569');
  swordGlint(ctx, t, o);
  wisps(ctx, t, o, { seed: 11, count: 110, rise: [8, 20], size: [3, 5.5], alpha: 0.4, front: true });
  motes(ctx, t, o, 'rgba(241,245,249,1)', 40, 29);
}

/** Wisps of cold light rising off the belt, thickest round the main plate: each one a short curling tendril. */
function wisps(ctx, t, { c, k, R1 }, f) {
  const ghost = ghostSprites();
  const rnd = seeded(f.seed);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < f.count; i++) {
    // More of them toward the top.
    const up = Math.pow(rnd(), 1.7);
    const a = -Math.PI / 2 + (rnd() < 0.5 ? -1 : 1) * up * Math.PI;
    const r0 = R1 + lerp(f.front ? 14 : 18, f.front ? 28 : 34, rnd()) * k;
    const lives = 1 + Math.floor(rnd() * 2);
    const age = lifeAt(t, lives, rnd());
    const [bx, by] = polar(c, c, r0, a);
    const swayAt = rnd();
    const lift = lerp(f.rise[0], f.rise[1], rnd()) * k * (1.15 - 0.5 * up);
    const size = lerp(f.size[0], f.size[1], rnd()) * k;
    // Drawn as a few stamps back along its path, so it reads as a tendril rather than a dot.
    for (let j = 0; j < 4; j++) {
      const at = age - j * 0.05;
      if (at <= 0) break;
      const x = bx + Math.sin(TAU * (at * 1.5 + swayAt)) * 6 * k * at;
      const y = by - lift * at;
      const s = size * lerp(0.7, 1.25, at) * (1 - j * 0.12);
      ctx.globalAlpha = Math.min(1, at * 6) * Math.pow(1 - at, 1.5) * f.alpha * (1 - j * 0.22);
      ctx.drawImage(ghost[Math.min(15, Math.floor(at * 15))], x - s * 0.8, y - s * 1.35, s * 1.6, s * 2.7);
    }
  }
  ctx.restore();
}

const STRAP = 22;

/** The strap: black leather, grained, stitched along both edges, studded between the plates. */
function strap(g, o) {
  const { c, k, R1 } = o;
  const Rs = R1 + STRAP * k;
  g.beginPath();
  g.arc(c, c, Rs, 0, TAU);
  g.arc(c, c, R1 - k, 0, TAU, true);
  g.closePath();
  g.fillStyle = stops(g.createRadialGradient(c, c, R1, c, c, Rs), [
    [0, '#020308'],
    [0.14, '#0C111C'],
    [0.42, '#1A2233'],
    [0.6, '#121826'],
    [0.86, '#090D17'],
    [1, '#010206'],
  ]);
  g.fill();
  // Grain.
  const rnd = seeded(211);
  for (let i = 0; i < 1500; i++) {
    const [x, y] = polar(c, c, lerp(R1 + 1 * k, Rs - 1 * k, rnd()), TAU * rnd());
    const light = rnd() < 0.45;
    g.fillStyle = light ? 'rgba(148,163,184,0.1)' : 'rgba(0,0,0,0.3)';
    g.beginPath();
    g.arc(x, y, lerp(0.5, 1.3, rnd()) * k, 0, TAU);
    g.fill();
  }
  const line = (r, style, w, dash) => {
    g.beginPath();
    g.arc(c, c, r, 0, TAU);
    g.setLineDash(dash ?? []);
    g.strokeStyle = style;
    g.lineWidth = w;
    g.stroke();
    g.setLineDash([]);
  };
  // Rolled edges, and a silver piping round the face.
  line(Rs - 0.6 * k, '#010204', 1.8 * k);
  line(Rs - 2.2 * k, 'rgba(148,163,184,0.28)', 0.9 * k);
  line(R1 + 0.9 * k, '#94A3B8', 2.2 * k);
  line(R1 + 0.6 * k, '#F8FAFC', 0.9 * k);
  line(R1 + 2.3 * k, '#010204', 1 * k);
  // Stitching: a whole number of stitches round each seam.
  for (const r of [R1 + 5.2 * k, Rs - 4.6 * k]) {
    const n = Math.round((TAU * r) / (5.6 * k));
    const pitch = (TAU * r) / n;
    line(r + 0.7 * k, 'rgba(0,0,0,0.7)', 1.5 * k, [pitch * 0.58, pitch * 0.42]);
    line(r, '#CBD5E1', 1.2 * k, [pitch * 0.58, pitch * 0.42]);
  }
  // Studs along the middle.
  const mid = R1 + (STRAP / 2) * k;
  for (const side of [1, -1]) {
    for (const phi of [40.5, 80, 86, 121, 127, 159, 165]) {
      const [x, y] = polar(c, c, mid, ang(phi * DEG, side));
      rivet(g, x, y, 3.3 * k);
    }
  }
}

/**
 * A plate that follows the strap: from phi p0 to p1 (radians), inside edge at rIn, its outline rOut(p)
 * for p along it (both in design pixels beyond the face); inset shrinks it; tip adds a point past p1.
 */
function arcPlate(g, { c, k, R1 }, side, p0, p1, rIn, rOut, inset = 0, tip = 0) {
  const da = inset / (R1 / k + 14);
  const q0 = p0 + da;
  const q1 = p1 - da;
  g.beginPath();
  g.arc(c, c, R1 + (rIn + inset) * k, ang(q0, side), ang(q1, side), side < 0);
  if (tip) g.lineTo(...polar(c, c, R1 + ((rIn + rOut(1)) / 2) * k, ang(q1 + tip - da * 0.8, side)));
  for (let s = 0; s <= 28; s++) {
    const p = 1 - s / 28;
    g.lineTo(...polar(c, c, R1 + (rOut(p) - inset) * k, ang(lerp(q0, q1, p), side)));
  }
  g.closePath();
}

const SILVER = [
  [0, '#1E293B'],
  [0.1, '#64748B'],
  [0.28, '#CBD5E1'],
  [0.42, '#FFFFFF'],
  [0.55, '#94A3B8'],
  [0.72, '#E2E8F0'],
  [0.9, '#64748B'],
  [1, '#1E293B'],
];

/** Fills and edges the current path as polished silver over the given radii. */
function silverFill(g, { c, k, R1 }, rIn, rMax) {
  g.save();
  g.shadowColor = 'rgba(0,2,10,0.85)';
  g.shadowBlur = 4 * k;
  g.fillStyle = stops(g.createRadialGradient(c, c, R1 + rIn * k, c, c, R1 + rMax * k), SILVER);
  g.fill();
  g.restore();
  g.lineJoin = 'round';
  g.lineWidth = 1.8 * k;
  g.strokeStyle = '#020617';
  g.stroke();
}

/** The etched ground inside a plate: satin and darker, so the raised silver stands off it. */
function etched(g, { c, k, R1 }, rIn, rMax) {
  g.fillStyle = stops(g.createRadialGradient(c, c, R1 + rIn * k, c, c, R1 + rMax * k), [
    [0, '#1B2536'],
    [0.45, '#4A5A72'],
    [0.7, '#33415A'],
    [1, '#1B2536'],
  ]);
  g.fill();
  g.lineWidth = 1.1 * k;
  g.strokeStyle = 'rgba(2,6,23,0.95)';
  g.stroke();
}

/** A raised silver leaf: base at the origin, pointing along +x; lit is the side (+1 / -1) that catches the light. */
function leaf(g, len, w, lit) {
  const edge = (s) => {
    g.quadraticCurveTo(len * 0.38, s * w, len, 0);
  };
  g.beginPath();
  g.moveTo(0, 0);
  edge(-1);
  g.quadraticCurveTo(len * 0.38, w, 0, 0);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = 1.5;
  g.strokeStyle = '#020617';
  g.stroke();
  g.fillStyle = '#7C8BA3';
  g.fill();
  g.beginPath();
  g.moveTo(0, 0);
  edge(-lit);
  g.closePath();
  g.fillStyle = '#FFFFFF';
  g.fill();
}

/** A side plate centred phi degrees from the top: a crowned cartouche, fluted, leaves round a setting for a gem. */
function sidePlate(g, o, side, phi, half, scale) {
  const { c, k, R1 } = o;
  const p0 = (phi - half) * DEG;
  const p1 = (phi + half) * DEG;
  // Shoulders at the ends, a swell through the middle, a peak at the centre.
  const rOut = (p) => {
    const arch = Math.pow(Math.sin(Math.PI * p), 0.45);
    const peak = Math.pow(Math.max(0, 1 - Math.abs(p - 0.5) / 0.17), 1.4);
    const notch = Math.pow(Math.max(0, 1 - Math.abs(Math.abs(p - 0.5) - 0.3) / 0.07), 2);
    return 19 + (10.5 * arch + 5.5 * peak - 2.2 * notch) * scale;
  };
  arcPlate(g, o, side, p0, p1, -1, rOut);
  silverFill(g, o, 0, 36);
  arcPlate(g, o, side, p0, p1, -1, rOut, 4);
  etched(g, o, 2, 34);
  // Fluting cut into the ground, fanning from the setting.
  const [sx, sy] = polar(c, c, R1 + 15.5 * k, ang(phi * DEG, side));
  g.save();
  arcPlate(g, o, side, p0, p1, -1, rOut, 4.4);
  g.clip();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    g.beginPath();
    g.moveTo(sx, sy);
    g.lineTo(sx + Math.cos(a) * 40 * k, sy + Math.sin(a) * 40 * k);
    g.lineWidth = 1.2 * k;
    g.strokeStyle = i % 2 ? 'rgba(241,245,249,0.3)' : 'rgba(2,6,23,0.4)';
    g.stroke();
  }
  g.restore();
  // A raised line inside the ground.
  arcPlate(g, o, side, p0, p1, -1, rOut, 6);
  g.lineWidth = 0.9 * k;
  g.strokeStyle = 'rgba(241,245,249,0.7)';
  g.stroke();
  // Leaves either side of the setting.
  for (const dir of [-1, 1]) {
    for (const [lean, len] of [[-34, 9], [0, 11.5], [34, 9]]) {
      g.save();
      g.translate(sx, sy);
      g.rotate(ang(phi * DEG, side) + (dir * side > 0 ? Math.PI / 2 : -Math.PI / 2) + lean * DEG);
      g.translate(7 * k * scale, 0);
      g.scale(k * scale, k * scale);
      leaf(g, len, 2.7, 1);
      g.restore();
    }
  }
  // The setting.
  const [x, y] = [sx, sy];
  g.beginPath();
  g.arc(x, y, 7.6 * k * scale, 0, TAU);
  g.fillStyle = stops(g.createLinearGradient(x - 7 * k, y - 7 * k, x + 7 * k, y + 7 * k), [[0, '#FFFFFF'], [0.5, '#94A3B8'], [1, '#1E293B']]);
  g.fill();
  g.lineWidth = 1.3 * k;
  g.strokeStyle = '#020617';
  g.stroke();
  g.beginPath();
  g.arc(x, y, 5.4 * k * scale, 0, TAU);
  g.fillStyle = '#0B1120';
  g.fill();
  // Rivets at its shoulders.
  for (const dir of [-1, 1]) {
    rivet(g, ...polar(c, c, R1 + 6 * k, ang((phi + dir * (half - 2.4)) * DEG, side)), 1.5 * k);
    rivet(g, ...polar(c, c, R1 + 22.5 * k, ang((phi + dir * (half - 2.6)) * DEG, side)), 1.5 * k);
  }
}

/** A wing of the main plate: sweeping from the medallion down the strap to a point, a laurel raised on it. */
function wing(g, o, side) {
  const { c, k, R1 } = o;
  const p0 = 4 * DEG;
  const p1 = 32 * DEG;
  const rOut = (p) => lerp(44, 22, smooth(p)) + 2.8 * Math.abs(Math.sin(Math.PI * 3 * p)) * (1 - p * 0.5);
  arcPlate(g, o, side, p0, p1, -1, rOut, 0, 4.5 * DEG);
  silverFill(g, o, 0, 44);
  arcPlate(g, o, side, p0, p1, -1, rOut, 4.2, 4.5 * DEG);
  etched(g, o, 2, 42);
  arcPlate(g, o, side, p0, p1, -1, rOut, 6.2, 4.5 * DEG);
  g.lineWidth = 0.9 * k;
  g.strokeStyle = 'rgba(241,245,249,0.6)';
  g.stroke();
  // The laurel: a stem down the middle of the wing, leaves in pairs shrinking toward the point.
  const stem = (q) => lerp(18.5, 11, smooth(q));
  const phiAt = (q) => lerp(9, 30.5, q) * DEG;
  g.beginPath();
  for (let s = 0; s <= 16; s++) {
    const q = s / 16;
    const pt = polar(c, c, R1 + stem(q) * k, ang(phiAt(q), side));
    if (s) g.lineTo(...pt);
    else g.moveTo(...pt);
  }
  g.lineWidth = 2.6 * k;
  g.strokeStyle = '#020617';
  g.stroke();
  g.lineWidth = 1.2 * k;
  g.strokeStyle = '#E2E8F0';
  g.stroke();
  const pairs = 7;
  for (let j = pairs - 1; j >= 0; j--) {
    const q = (j + 0.6) / pairs;
    const a = ang(phiAt(q), side);
    const [x, y] = polar(c, c, R1 + stem(q) * k, a);
    // Along the strap, away from the medallion.
    const along = a + (side * Math.PI) / 2;
    for (const out of [1, -1]) {
      g.save();
      g.translate(x, y);
      g.rotate(along - out * side * 40 * DEG);
      g.scale(k, k);
      leaf(g, out > 0 ? lerp(15, 7.5, q) : lerp(9.5, 6, q), out > 0 ? 3.4 : 2.8, out * side);
      g.restore();
    }
  }
  rivet(g, ...polar(c, c, R1 + 9.5 * k, ang(33.4 * DEG, side)), 1.6 * k);
}

/** The small round plate at the bottom that carries the card's gem. */
function endPlate(g, o) {
  const { c, k, R1 } = o;
  const x = c;
  const y = c + R1 + 13 * k;
  const pts = 8;
  g.beginPath();
  for (let i = 0; i < pts * 2; i++) {
    const a = (i / (pts * 2)) * TAU - Math.PI / 2;
    const r = (i % 2 ? 12.6 : 15) * k;
    if (i) g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
  g.save();
  g.shadowColor = 'rgba(0,2,10,0.85)';
  g.shadowBlur = 4 * k;
  g.fillStyle = stops(g.createLinearGradient(x - 14 * k, y - 14 * k, x + 14 * k, y + 14 * k), [
    [0, '#FFFFFF'],
    [0.3, '#CBD5E1'],
    [0.55, '#64748B'],
    [0.75, '#E2E8F0'],
    [1, '#1E293B'],
  ]);
  g.fill();
  g.restore();
  g.lineJoin = 'round';
  g.lineWidth = 1.8 * k;
  g.strokeStyle = '#020617';
  g.stroke();
  g.beginPath();
  g.arc(x, y, 9.4 * k, 0, TAU);
  g.fillStyle = '#0B1120';
  g.fill();
  g.lineWidth = 1 * k;
  g.strokeStyle = 'rgba(226,232,240,0.7)';
  g.stroke();
}

/** A sword, point up, crossing the origin 36 below its tip. */
function sword(g) {
  // Blade: two facets along a ridge.
  g.lineJoin = 'round';
  const blade = () => {
    g.beginPath();
    g.moveTo(0, -36);
    g.lineTo(2.1, -30);
    g.lineTo(2.5, 8);
    g.lineTo(-2.5, 8);
    g.lineTo(-2.1, -30);
    g.closePath();
  };
  blade();
  g.lineWidth = 2.2;
  g.strokeStyle = '#020617';
  g.stroke();
  g.fillStyle = '#FFFFFF';
  g.fill();
  g.beginPath();
  g.moveTo(0, -36);
  g.lineTo(2.1, -30);
  g.lineTo(2.5, 8);
  g.lineTo(0, 8);
  g.closePath();
  g.fillStyle = '#8795AB';
  g.fill();
  // A fuller down the blade.
  g.beginPath();
  g.moveTo(0, -24);
  g.lineTo(0, 6);
  g.lineWidth = 0.7;
  g.strokeStyle = 'rgba(2,6,23,0.55)';
  g.stroke();
  g.lineWidth = 2.2;
  g.strokeStyle = '#020617';
  // Guard, grip, pommel.
  g.beginPath();
  g.moveTo(-8.5, 7);
  g.quadraticCurveTo(0, 10, 8.5, 7);
  g.lineTo(8.5, 10);
  g.quadraticCurveTo(0, 13, -8.5, 10);
  g.closePath();
  g.stroke();
  g.fillStyle = stops(g.createLinearGradient(-8, 0, 8, 0), [[0, '#FFFFFF'], [0.5, '#CBD5E1'], [1, '#64748B']]);
  g.fill();
  g.beginPath();
  g.rect(-1.7, 11.5, 3.4, 7.5);
  g.stroke();
  g.fillStyle = '#1E293B';
  g.fill();
  g.beginPath();
  for (const y of [13.4, 15.4, 17.4]) {
    g.moveTo(-1.7, y);
    g.lineTo(1.7, y);
  }
  g.lineWidth = 0.7;
  g.strokeStyle = '#CBD5E1';
  g.stroke();
  g.beginPath();
  g.arc(0, 21, 2.7, 0, TAU);
  g.lineWidth = 2.4;
  g.strokeStyle = '#020617';
  g.stroke();
  g.fillStyle = stops(g.createRadialGradient(-0.8, 20.2, 0.2, 0, 21, 2.7), [[0, '#FFFFFF'], [1, '#64748B']]);
  g.fill();
}

const MEDAL = { rx: 38, ry: 27, lift: 26.5, tilt: 59, sword: 1.08 };

/** The main plate's medallion: a wide oval, a beaded silver rim, an etched ground, crossed swords raised on it. */
function medallion(g, o) {
  const { c, k, R1 } = o;
  const x = c;
  const y = c - R1 - MEDAL.lift * k;
  const oval = (inset) => {
    g.beginPath();
    g.ellipse(x, y, (MEDAL.rx - inset) * k, (MEDAL.ry - inset) * k, 0, 0, TAU);
  };
  oval(0);
  g.save();
  g.shadowColor = 'rgba(0,2,10,0.9)';
  g.shadowBlur = 6 * k;
  g.fillStyle = stops(g.createLinearGradient(x - MEDAL.rx * k, y - MEDAL.ry * k, x + MEDAL.rx * k, y + MEDAL.ry * k), [
    [0, '#FFFFFF'],
    [0.22, '#CBD5E1'],
    [0.45, '#64748B'],
    [0.62, '#F1F5F9'],
    [0.8, '#94A3B8'],
    [1, '#334155'],
  ]);
  g.fill();
  g.restore();
  g.lineWidth = 2 * k;
  g.strokeStyle = '#020617';
  g.stroke();
  // Beading round the rim: a whole number of beads round the oval.
  const a = (MEDAL.rx - 3.5) * k;
  const b = (MEDAL.ry - 3.5) * k;
  const around = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
  const beads = 58;
  g.save();
  g.setLineDash([0.01, around / beads - 0.01]);
  g.lineCap = 'round';
  oval(3.5);
  g.lineWidth = 3.1 * k;
  g.strokeStyle = '#1E293B';
  g.stroke();
  g.lineWidth = 2 * k;
  g.strokeStyle = '#FFFFFF';
  g.stroke();
  g.restore();
  // The ground, with a sunburst etched in it.
  oval(6.8);
  g.fillStyle = stops(g.createRadialGradient(x, y, 0, x, y, MEDAL.rx * k), [[0, '#3B4A63'], [0.5, '#162033'], [1, '#060A14']]);
  g.fill();
  g.lineWidth = 1.2 * k;
  g.strokeStyle = '#020617';
  g.stroke();
  g.save();
  g.clip();
  for (let i = 0; i < 40; i++) {
    const ra = (i / 40) * TAU;
    g.beginPath();
    g.moveTo(x + Math.cos(ra) * 5 * k, y + Math.sin(ra) * 5 * k);
    g.lineTo(x + Math.cos(ra) * MEDAL.rx * k, y + Math.sin(ra) * MEDAL.rx * k);
    g.lineWidth = (i % 2 ? 0.6 : 1.1) * k;
    g.strokeStyle = 'rgba(203,213,225,0.22)';
    g.stroke();
  }
  g.restore();
  // The swords, crossed.
  for (const tilt of [MEDAL.tilt, -MEDAL.tilt]) {
    g.save();
    g.translate(x, y + 3 * k);
    g.rotate(tilt * DEG);
    g.scale(k * MEDAL.sword, k * MEDAL.sword);
    g.shadowColor = 'rgba(0,0,0,0.8)';
    g.shadowBlur = 3 * k;
    sword(g);
    g.restore();
  }
}

/** A glint that runs up each blade in turn, and a star where they cross. */
function swordGlint(ctx, t, { c, k, R1 }) {
  const x = c;
  const y = c - R1 - (MEDAL.lift - 3) * k;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const star = sprite('rgba(255,255,255,1)', 64);
  for (const [tilt, phase] of [[MEDAL.tilt, 0], [-MEDAL.tilt, 0.5]]) {
    const age = lifeAt(t, 1, phase);
    if (age > 0.4) continue;
    const q = age / 0.4;
    const d = lerp(6, -36 * MEDAL.sword, q) * k;
    const a = tilt * DEG;
    const px = x - Math.sin(a) * d;
    const py = y + Math.cos(a) * d;
    const s = 8 * k * Math.sin(Math.PI * q);
    ctx.globalAlpha = Math.sin(Math.PI * q);
    ctx.drawImage(star, px - s, py - s, s * 2, s * 2);
  }
  const tw = 0.5 + 0.5 * wave(t, 2);
  ctx.globalAlpha = 0.15 + 0.35 * tw;
  const s = (4 + 4 * tw) * k;
  ctx.drawImage(star, x - s, y - s, s * 2, s * 2);
  ctx.restore();
}
})();
