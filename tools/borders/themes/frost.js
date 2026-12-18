// Frost: an ice crown. A pale, frozen metal ring; crystals of ice grow off it, tallest at the top like the
// points of a crown, hanging as icicles at the bottom. Rime creeps over the metal, a slow glint sweeps the
// ice (each crystal flashes as it passes), snow drifts down and cold mist sinks off the ring.

(() => {
registerTheme({
  id: 'frost',
  name: 'Frost',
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
    const list = shardList();

    backGlow(ctx, t, o);
    mist(ctx, t, o, { seed: 23, count: 34, alpha: 0.15 });
    shards(ctx, t, o, list.far);
    shards(ctx, t, o, list.back);
    ring(ctx, t, o);
    rime(ctx, t, o);
    shards(ctx, t, o, list.front);
    gem(ctx, t, { ...o, color: opts.gem ?? '#0EA5E9' });
    emblem(ctx, t, o);
    glints(ctx, t, o, list);
    mist(ctx, t, o, { seed: 57, count: 16, alpha: 0.08 });
    snow(ctx, t, o);
    clearFace(ctx, c, c, R1, 0.5);
    fadeToEdge(ctx, 0.94);
  },
  /** Behind initials when there's no photo: deep winter night, frost creeping in from the rim, snow falling. */
  inner(ctx, t) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    const k = S / 512;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R1, 0, TAU);
    ctx.clip();
    const g = ctx.createRadialGradient(c, c - R1 * 0.2, R1 * 0.1, c, c, R1 * 1.05);
    g.addColorStop(0, '#0B3A5A');
    g.addColorStop(0.55, '#072741');
    g.addColorStop(1, '#03111F');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // A cold light breathing at the rim.
    const rim = ctx.createRadialGradient(c, c, R1 * 0.62, c, c, R1);
    rim.addColorStop(0, 'rgba(125,211,252,0)');
    rim.addColorStop(1, `rgba(125,211,252,${0.3 + 0.08 * wave(t, 1)})`);
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, S, S);
    // Frost ferns growing in from the rim: they creep forward and draw back.
    const rnd = seeded(73);
    ctx.lineCap = 'round';
    for (let i = 0; i < 54; i++) {
      const a = (i / 54) * TAU + (rnd() - 0.5) * 0.06;
      const grow = 0.72 + 0.28 * wave(t, 1, (i / 54) * 3 + rnd() * 0.2);
      const len = (16 + rnd() * 40) * k * grow;
      fern(ctx, c + Math.cos(a) * R1, c + Math.sin(a) * R1, a + Math.PI + (rnd() - 0.5) * 0.5, len, k, 0.2 + rnd() * 0.28);
    }
    // Snow falling through it.
    ctx.globalCompositeOperation = 'lighter';
    const flake = sprite('rgba(240,249,255,1)', 32);
    for (let i = 0; i < 60; i++) {
      const age = lifeAt(t, 1 + Math.floor(rnd() * 2), rnd());
      const ph = rnd();
      const x = c + (rnd() * 2 - 1) * R1 * 0.95 + Math.sin(TAU * (age + ph)) * 7 * k;
      const y = c - R1 * 1.05 + age * R1 * (1.5 + rnd() * 0.7);
      const s = (0.8 + rnd() * 1.7) * k;
      ctx.globalAlpha = Math.sin(Math.PI * age) * (0.35 + rnd() * 0.45);
      ctx.drawImage(flake, x - s * 3, y - s * 3, s * 6, s * 6);
    }
    ctx.restore();
  },
});

const DEG = Math.PI / 180;

/** A frost fern: a spine from (x, y) along dir, with side branches that get shorter toward its tip. */
function fern(ctx, x, y, dir, len, k, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(dir);
  ctx.strokeStyle = `rgba(224,242,254,${alpha})`;
  ctx.lineWidth = Math.max(0.7, 1 * k);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len, 0);
  const n = Math.max(2, Math.floor(len / (6 * k)));
  for (let b = 1; b <= n; b++) {
    const bx = (len * b) / (n + 1);
    const bl = len * 0.3 * (1 - b / (n + 1.5));
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx + bl * 0.6, -bl);
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx + bl * 0.6, bl);
  }
  ctx.stroke();
  ctx.restore();
}

function backGlow(ctx, t, { S, c, k, R1 }) {
  const pulse = 0.88 + 0.12 * wave(t, 1);
  const g = ctx.createRadialGradient(c, c - 6 * k, R1, c, c - 6 * k, c);
  g.addColorStop(0, 'rgba(56,189,248,0)');
  g.addColorStop(0.2, `rgba(56,189,248,${0.42 * pulse})`);
  g.addColorStop(0.55, `rgba(14,116,170,${0.2 * pulse})`);
  g.addColorStop(1, 'rgba(12,74,110,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
}

/** Cold mist: big soft puffs that hang round the ring and sink. */
function mist(ctx, t, o, f) {
  const rnd = seeded(f.seed);
  const puff = sprite('rgba(186,230,253,1)', 64);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < f.count; i++) {
    // More of it low down: cold air sinks.
    const a = (90 + (rnd() * 2 - 1) * (rnd() < 0.6 ? 100 : 180)) * DEG;
    const age = lifeAt(t, 1, rnd());
    const r = o.R2 + (rnd() * 22 - 6) * o.k;
    const turn = (rnd() < 0.5 ? 1 : -1) * 0.22 * age;
    const [x, y0] = polar(o.c, o.c, r, a + turn);
    const y = y0 + 12 * o.k * age;
    const s = (22 + rnd() * 24) * o.k;
    ctx.globalAlpha = Math.sin(Math.PI * age) * f.alpha * (0.6 + rnd() * 0.8);
    ctx.drawImage(puff, x - s, y - s * 0.7, s * 2, s * 1.4);
  }
  ctx.restore();
}

let SHARDS = null;
/** How long a crystal grows at off degrees from the top: tallest at the crown, icicles at the bottom. */
const reach = (off) => 17.5 + 28.5 * Math.exp(-Math.pow(off / 46, 2)) + 11 * Math.exp(-Math.pow((180 - off) / 22, 2));
/** Where a crystal at a (degrees) points: out from the ring, pulled upward (down, for the icicles). */
function grow(a, off, pull = 1) {
  const down = smooth(clamp01((off - 128) / 24));
  const by = lerp(-0.5, 0.9, down) * pull * clamp01(off / 25);
  return Math.atan2(Math.sin(a * DEG) + by, Math.cos(a * DEG)) / DEG;
}
const offTop = (a) => Math.abs(((((a + 90 + 180) % 360) + 360) % 360) - 180);
/**
 * Every crystal on the ring, in design units (a 512 canvas). a: where on the ring (degrees, -90 is the
 * top); dir: where it points; base: how far its foot sits from the ring's outer edge.
 */
function shardList() {
  if (SHARDS) return SHARDS;
  const rnd = seeded(41);
  const far = [];
  const back = [];
  const front = [];
  // The crown and the crust: a crystal every 7.5 degrees, tall and short in turn, tallest in the middle.
  const n = 48;
  for (let i = 0; i < n; i++) {
    const fixed = i === 0 || i === n / 2;
    const a = -90 + (i * 360) / n + (fixed ? 0 : (rnd() - 0.5) * 3);
    const off = offTop(a);
    const tall = i % 2 === 0;
    const len = reach(off) * (tall ? 0.94 + rnd() * 0.06 : 0.56 + rnd() * 0.14);
    const w = Math.max(7, len * (0.34 + rnd() * 0.06));
    const dir = grow(a, off) + (fixed ? 0 : (rnd() - 0.5) * 8);
    back.push({ a, dir, len, w, base: -6, main: tall, glint: tall && (off < 100 || off > 150) });
    // Smaller crystals crowd its foot.
    for (const f of [-1, 1]) {
      if (rnd() < 0.2) continue;
      back.push({ a: a + f * (2.6 + rnd() * 1.4), dir: dir + f * (16 + rnd() * 16), len: len * (0.36 + rnd() * 0.2), w: w * 0.6, base: -5 });
    }
    // Behind and between: broad, deep blue ice that gives the crown its mass.
    const fa = a + 360 / n / 2 + (rnd() - 0.5) * 2;
    const foff = offTop(fa);
    const flen = reach(foff) * (0.62 + rnd() * 0.2);
    far.push({ a: fa, dir: grow(fa, foff, 0.8) + (rnd() - 0.5) * 14, len: flen, w: flen * 0.52, base: -7, deep: true });
  }
  back.sort((p, q) => p.len - q.len);
  // In front of the ring: small crystals biting over its outer edge.
  for (let i = 0; i < 96; i++) {
    const a = -90 + (i * 360) / 96 + (rnd() - 0.5) * 3;
    front.push({ a, dir: grow(a, offTop(a), 0.7) + (rnd() * 2 - 1) * 30, len: 5 + rnd() * 7, w: 3.8 + rnd() * 2.6, base: -2.5, small: true });
  }
  SHARDS = { far, back, front };
  return SHARDS;
}

/** How brightly the travelling glint lights something at angle a (degrees) right now. */
const glintAt = (t, a, sharp = 14) => Math.pow(Math.max(0, Math.cos(TAU * (t - 0.03 - (a + 90) / 360))), sharp);

/**
 * One crystal of ice: its foot at the origin, pointing along +x. A long prism with a pointed end, split
 * down a ridge into a lit face and a shaded face; hit (0..1) is the glint passing over it.
 */
function shard(ctx, len, w, hit, small, deep) {
  const hw = w / 2;
  const sh = len * 0.66;
  const rd = -hw * 0.2; // the ridge sits off-centre: the lit face is the narrow one
  const tip = hw * 0.12;
  const lit = ctx.createLinearGradient(0, 0, len, 0);
  if (deep) {
    lit.addColorStop(0, 'rgba(8,47,73,0.9)');
    lit.addColorStop(0.4, 'rgba(14,116,170,0.9)');
    lit.addColorStop(0.8, 'rgba(56,189,248,0.92)');
    lit.addColorStop(1, 'rgba(186,230,253,0.95)');
  } else {
    lit.addColorStop(0, 'rgba(14,90,134,0.95)');
    lit.addColorStop(0.3, 'rgba(96,196,244,0.95)');
    lit.addColorStop(0.7, 'rgba(206,238,254,0.97)');
    lit.addColorStop(1, 'rgba(255,255,255,1)');
  }
  const shade = ctx.createLinearGradient(0, 0, len, 0);
  if (deep) {
    shade.addColorStop(0, 'rgba(4,28,48,0.9)');
    shade.addColorStop(0.5, 'rgba(7,68,108,0.9)');
    shade.addColorStop(1, 'rgba(14,140,200,0.92)');
  } else {
    shade.addColorStop(0, 'rgba(6,40,66,0.95)');
    shade.addColorStop(0.35, 'rgba(10,104,160,0.95)');
    shade.addColorStop(0.75, 'rgba(56,176,236,0.95)');
    shade.addColorStop(1, 'rgba(186,230,253,1)');
  }
  // Shaded face (the whole outline), then the lit face over its upper part.
  ctx.beginPath();
  ctx.moveTo(0, -hw);
  ctx.lineTo(sh, -hw * 0.84);
  ctx.lineTo(len, tip);
  ctx.lineTo(sh * 1.05, hw * 0.8);
  ctx.lineTo(0, hw);
  ctx.closePath();
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = small ? 0.8 : 1.1;
  ctx.strokeStyle = 'rgba(3,26,46,0.85)';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -hw);
  ctx.lineTo(sh, -hw * 0.84);
  ctx.lineTo(len, tip);
  ctx.lineTo(sh, rd);
  ctx.lineTo(0, rd * 0.6);
  ctx.closePath();
  ctx.fillStyle = lit;
  ctx.fill();
  if (!small) {
    // The end's facets: a pale one toward the light, a mid one away from it.
    ctx.beginPath();
    ctx.moveTo(sh, -hw * 0.84);
    ctx.lineTo(len, tip);
    ctx.lineTo(sh, rd);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sh, rd);
    ctx.lineTo(len, tip);
    ctx.lineTo(sh * 1.05, hw * 0.8);
    ctx.closePath();
    ctx.fillStyle = 'rgba(125,211,252,0.35)';
    ctx.fill();
    // Lines inside the ice.
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(len * 0.12, hw * 0.45);
    ctx.lineTo(sh * 0.9, hw * 0.3);
    ctx.moveTo(sh, -hw * 0.84);
    ctx.lineTo(sh, rd);
    ctx.lineTo(sh * 1.05, hw * 0.8);
    ctx.stroke();
  }
  // The ridge and the lit edge: thin bright lines.
  ctx.beginPath();
  ctx.moveTo(len * 0.08, rd * 0.6);
  ctx.lineTo(sh, rd);
  ctx.lineTo(len, tip);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = small ? 0.6 : 0.9;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(len * 0.1, -hw * 0.96);
  ctx.lineTo(sh, -hw * 0.8);
  ctx.lineTo(len * 0.98, tip);
  ctx.strokeStyle = 'rgba(240,249,255,0.6)';
  ctx.lineWidth = small ? 0.5 : 0.8;
  ctx.stroke();
  if (hit > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = hit * 0.7;
    ctx.beginPath();
    ctx.moveTo(0, -hw);
    ctx.lineTo(sh, -hw * 0.84);
    ctx.lineTo(len, tip);
    ctx.lineTo(sh * 1.05, hw * 0.8);
    ctx.lineTo(0, hw);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, 'rgba(186,230,253,0.1)');
    g.addColorStop(1, 'rgba(255,255,255,0.9)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }
}

function shards(ctx, t, o, list) {
  for (const s of list) {
    const [x, y] = polar(o.c, o.c, o.R2 + s.base * o.k, s.a * DEG);
    const dir = s.dir * DEG;
    // The lit face turns toward the light (top left).
    const flip = Math.cos(dir) - Math.sin(dir) < 0 ? -1 : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(dir);
    ctx.scale(1, flip);
    shard(ctx, s.len * o.k, s.w * o.k, glintAt(t, s.a) * (s.deep ? 0.5 : 1), s.small, s.deep);
    ctx.restore();
  }
}

/** A four-pointed sparkle. */
function star(ctx, x, y, r, alpha, rot = 0) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, alpha);
  const glow = sprite('rgba(186,230,253,1)', 32);
  ctx.drawImage(glow, x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r * 0.7);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r * 0.7);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.fill();
  ctx.restore();
}

/** Sparkles: one on each big crystal's tip as the glint passes, and a scatter that twinkles on its own. */
function glints(ctx, t, o, list) {
  for (const s of list.back) {
    if (!s.glint) continue;
    const [bx, by] = polar(o.c, o.c, o.R2 + s.base * o.k, s.a * DEG);
    const x = bx + Math.cos(s.dir * DEG) * s.len * o.k * 0.97;
    const y = by + Math.sin(s.dir * DEG) * s.len * o.k * 0.97;
    star(ctx, x, y, (5 + s.len * 0.16) * o.k, glintAt(t, s.a, 10) * 1.1);
  }
  const rnd = seeded(88);
  for (let i = 0; i < 26; i++) {
    const a = rnd() * TAU;
    const r = o.R1 + (4 + rnd() * 40) * o.k;
    const [x, y] = polar(o.c, o.c, r, a);
    const tw = Math.pow(Math.max(0, wave(t, 1 + Math.floor(rnd() * 3), rnd())), 6);
    star(ctx, x, y, (3 + rnd() * 3.5) * o.k, tw * 0.9, rnd() * 0.5);
  }
}

/** Snow motes drifting down past the ring. */
function snow(ctx, t, o) {
  const rnd = seeded(12);
  const flake = sprite('rgba(240,249,255,1)', 32);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 70; i++) {
    const a = rnd() * TAU;
    const r0 = o.R1 + (2 + rnd() * 50) * o.k;
    const phase = rnd();
    const age = lifeAt(t, 1 + Math.floor(rnd() * 2), phase);
    const [x0, y0] = polar(o.c, o.c, r0, a);
    const fall = (22 + rnd() * 30) * o.k;
    const x = x0 + Math.sin(TAU * (age * 1.5 + phase)) * 5 * o.k;
    const y = y0 - fall * 0.5 + fall * age;
    const s = (rnd() < 0.2 ? 1.3 + rnd() * 0.9 : 0.5 + rnd() * 0.6) * o.k;
    ctx.globalAlpha = Math.sin(Math.PI * age) * (0.6 + 0.4 * rnd());
    ctx.drawImage(flake, x - s * 3, y - s * 3, s * 6, s * 6);
  }
  ctx.restore();
}

/** The ring: frozen pale metal in two bands, a slow glint travelling round it, ice studs along it. */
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
  metal(Rm, R2, [[0, '#06263F'], [0.16, '#2E8FC2'], [0.42, '#A9E1FA'], [0.56, '#F0F9FF'], [0.7, '#9ADAF8'], [0.86, '#1D7FB4'], [1, '#082F49']]);
  metal(R1, Rm, [[0, '#041B2E'], [0.45, '#14679A'], [0.62, '#3FA4D6'], [1, '#062A44']]);
  ctx.save();
  band(R1, R2);
  ctx.clip();
  // Light from the top left, shade at the bottom right.
  const lit = ctx.createConicGradient(-Math.PI * 0.75, c, c);
  lit.addColorStop(0, 'rgba(255,255,255,0.42)');
  lit.addColorStop(0.2, 'rgba(255,255,255,0)');
  lit.addColorStop(0.5, 'rgba(2,20,40,0.42)');
  lit.addColorStop(0.8, 'rgba(255,255,255,0)');
  lit.addColorStop(1, 'rgba(255,255,255,0.42)');
  ctx.fillStyle = lit;
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  // The glint: a bright bar with a faint one trailing it, once round per loop.
  const sheen = ctx.createConicGradient(TAU * t - Math.PI / 2, c, c);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.03, 'rgba(255,255,255,0.95)');
  sheen.addColorStop(0.075, 'rgba(224,242,254,0)');
  sheen.addColorStop(0.5, 'rgba(224,242,254,0)');
  sheen.addColorStop(0.53, 'rgba(224,242,254,0.4)');
  sheen.addColorStop(0.57, 'rgba(224,242,254,0)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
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
  arc(R2 - 1.6 * k, 'rgba(255,255,255,0.7)', 1.3 * k);
  arc(Rm + 1.3 * k, 'rgba(224,242,254,0.55)', 1.1 * k);
  arc(Rm, 'rgba(2,20,38,0.8)', 1.4 * k);
  arc(R1 + 1.4 * k, 'rgba(186,230,253,0.45)', 1 * k);
  arc(R2 + 0.8 * k, 'rgba(2,18,34,0.85)', 1.8 * k);
  arc(R1 - 0.4 * k, 'rgba(2,18,34,0.9)', 1.6 * k);
  // Ice studs cut into the outer band; the glint lights each as it passes.
  const mid = (Rm + R2) / 2;
  const n = 48;
  for (let i = 0; i < n; i++) {
    const deg = (i / n) * 360 - 90;
    const hit = glintAt(t, deg, 10);
    const [x, y] = polar(c, c, mid, deg * DEG);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(deg * DEG + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-3.4 * k, 0);
    ctx.lineTo(0, -2 * k);
    ctx.lineTo(3.4 * k, 0);
    ctx.lineTo(0, 2 * k);
    ctx.closePath();
    ctx.fillStyle = `rgba(${lerp(12, 255, hit) | 0},${lerp(90, 255, hit) | 0},${lerp(140, 255, hit) | 0},${0.7 + 0.3 * hit})`;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-3.4 * k, 0);
    ctx.lineTo(0, 2 * k);
    ctx.lineTo(3.4 * k, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 0.7 * k;
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Rime: frost ferns creeping over the metal. Most grow across the dark inner band (where they show), the
 * rest bite in from the outer edge; they creep forward and draw back, a wave of it going round the ring.
 */
function rime(ctx, t, o) {
  const { c, k, R1, R2 } = o;
  const Rm = R1 + (R2 - R1) * 0.34;
  const rnd = seeded(17);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 360; i++) {
    const a = rnd() * TAU;
    const inner = rnd() < 0.6;
    const creep = 0.6 + 0.4 * wave(t, 1, (a / TAU) * 2 + rnd() * 0.25);
    const len = (3 + rnd() * (inner ? 6 : 8.5)) * k * creep;
    const [x, y] = polar(c, c, inner ? (rnd() < 0.5 ? Rm - 0.5 * k : R1 + 0.5 * k) : R2 - 0.5 * k, a);
    // Along the band, leaning across it.
    const dir = inner ? a + (rnd() < 0.5 ? 1 : -1) * (Math.PI / 2) + (rnd() - 0.5) * 1.1 : a + Math.PI + (rnd() - 0.5) * 0.9;
    fern(ctx, x, y, dir, len, k * 0.8, inner ? 0.5 + rnd() * 0.45 : 0.4 + rnd() * 0.4);
  }
  ctx.restore();
}

/** The crown's jewel: a six-sided plate of ice on the top of the ring, a snowflake turning inside it. */
function emblem(ctx, t, o) {
  const { c, k, R2 } = o;
  const x = c;
  const y = c - R2 + 5.5 * k;
  const r = 12 * k;
  const hex = (rad, rot = -Math.PI / 2) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = rot + (i * TAU) / 6;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
  };
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.6 + 0.2 * wave(t, 2);
  ctx.drawImage(sprite('rgba(125,211,252,1)', 64), x - r * 2.6, y - r * 2.6, r * 5.2, r * 5.2);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  // The setting: pale frozen metal.
  const m = ctx.createLinearGradient(-r, -r, r, r);
  m.addColorStop(0, '#FFFFFF');
  m.addColorStop(0.35, '#A9E1FA');
  m.addColorStop(0.7, '#1D7FB4');
  m.addColorStop(1, '#06263F');
  hex(r);
  ctx.fillStyle = m;
  ctx.fill();
  ctx.lineWidth = 1.4 * k;
  ctx.strokeStyle = '#03192C';
  ctx.stroke();
  // The ice inside it: six facets, lit from the top left.
  const ri = r * 0.76;
  for (let i = 0; i < 6; i++) {
    const a0 = -Math.PI / 2 + (i * TAU) / 6;
    const a1 = a0 + TAU / 6;
    const facing = Math.cos((a0 + a1) / 2 + Math.PI * 0.75); // 1 toward the light
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a0) * ri, Math.sin(a0) * ri);
    ctx.lineTo(Math.cos(a1) * ri, Math.sin(a1) * ri);
    ctx.closePath();
    const v = 0.5 + 0.5 * facing;
    ctx.fillStyle = `rgb(${lerp(6, 70, v) | 0},${lerp(52, 170, v) | 0},${lerp(92, 232, v) | 0})`;
    ctx.fill();
  }
  hex(ri);
  ctx.lineWidth = 1 * k;
  ctx.strokeStyle = 'rgba(2,20,38,0.9)';
  ctx.stroke();
  // The snowflake: six arms with barbs, a sixth of a turn per loop (it looks the same after one).
  ctx.rotate((t * TAU) / 6);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.15 * k;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const L = ri * 0.86;
    ctx.moveTo(0, 0);
    ctx.lineTo(ca * L, sa * L);
    for (const at of [0.45, 0.7]) {
      for (const sd of [-1, 1]) {
        const b = a + sd * 1.05;
        const bl = L * (at === 0.45 ? 0.3 : 0.2);
        ctx.moveTo(ca * L * at, sa * L * at);
        ctx.lineTo(ca * L * at + Math.cos(b) * bl, sa * L * at + Math.sin(b) * bl);
      }
    }
  }
  ctx.stroke();
  ctx.restore();
  // A bright point at its heart.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.7 + 0.3 * wave(t, 2, 0.25);
  ctx.drawImage(sprite('rgba(255,255,255,1)', 32), x - 5 * k, y - 5 * k, 10 * k, 10 * k);
  ctx.restore();
}

/** The card's gem, set in the bottom of the ring over the long icicle. */
function gem(ctx, t, o) {
  const { c, k, R1, R2, color } = o;
  const x = c;
  const y = c + (R1 + R2) / 2;
  const s = 5.4 * k;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.55 + 0.25 * wave(t, 2);
  ctx.drawImage(sprite('rgba(56,189,248,1)', 64), x - s * 2.6, y - s * 2.6, s * 5.2, s * 5.2);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.82, 0);
  ctx.lineTo(0, s * 1.08);
  ctx.lineTo(-s * 0.82, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(-s, -s, s, s);
  g.addColorStop(0, '#F0F9FF');
  g.addColorStop(0.38, color);
  g.addColorStop(1, '#082F49');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.4 * k;
  ctx.strokeStyle = '#03192C';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(0, s * 1.08);
  ctx.moveTo(-s * 0.82, 0);
  ctx.lineTo(s * 0.82, 0);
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
