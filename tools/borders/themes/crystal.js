// Crystal: a holy diadem. Polished silver with an indigo enamel band; faceted crystals set round it, rising
// to a large jewel at the top between pearl-tipped points; scalloped silver wire and seed pearls round the
// rest, a drop crystal at the bottom. Soft rays of light turn slowly behind it, the facets catch the light
// one after another, and motes of light rise. Silver, white, sky blue and lavender: no gold anywhere.

(() => {
registerTheme({
  id: 'crystal',
  name: 'Crystal',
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

    backGlow(ctx, t, o);
    rays(ctx, t, o);
    filigree(ctx, t, o);
    ring(ctx, t, o);
    crest(ctx, t, o);
    milgrain(ctx, t, o);
    for (const j of JEWELS) jewel(ctx, t, o, j, opts.gem);
    mount(ctx, t, o);
    flares(ctx, t, o);
    motes(ctx, t, o);
    clearFace(ctx, c, c, R1, 0.5);
    fadeToEdge(ctx, 0.94);
  },
  /** Behind initials when there's no photo: a deep indigo vault, light falling from above, motes rising. */
  inner(ctx, t) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    const k = S / 512;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R1, 0, TAU);
    ctx.clip();
    const g = ctx.createRadialGradient(c, c - R1 * 0.75, R1 * 0.1, c, c, R1 * 1.2);
    g.addColorStop(0, '#3B3A8C');
    g.addColorStop(0.4, '#1F1D52');
    g.addColorStop(1, '#0A0A22');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // Rays falling from above the top of the circle, each brightening and dimming in its own time.
    ctx.globalCompositeOperation = 'lighter';
    const rnd = seeded(31);
    const ox = c;
    const oy = c - R1 * 1.35;
    for (let i = 0; i < 13; i++) {
      const a = (90 + (i - 6) * 9.5 + (rnd() - 0.5) * 3) * DEG;
      const half = (1.6 + rnd() * 2.2) * DEG;
      const reach = R1 * (1.9 + rnd() * 0.5);
      const al = (0.05 + rnd() * 0.07) * (0.6 + 0.4 * wave(t, 1 + Math.floor(rnd() * 2), rnd()));
      const gr = ctx.createRadialGradient(ox, oy, R1 * 0.3, ox, oy, reach);
      gr.addColorStop(0, `rgba(224,231,255,${al * 1.6})`);
      gr.addColorStop(0.55, `rgba(196,181,253,${al})`);
      gr.addColorStop(1, 'rgba(147,197,253,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(a - half) * reach, oy + Math.sin(a - half) * reach);
      ctx.lineTo(ox + Math.cos(a + half) * reach, oy + Math.sin(a + half) * reach);
      ctx.closePath();
      ctx.fill();
    }
    // A soft light at the rim, breathing.
    const rim = ctx.createRadialGradient(c, c, R1 * 0.66, c, c, R1);
    rim.addColorStop(0, 'rgba(165,180,252,0)');
    rim.addColorStop(1, `rgba(165,180,252,${0.24 + 0.07 * wave(t, 1)})`);
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, S, S);
    // Motes of light rising.
    const white = sprite('rgba(241,245,249,1)', 32);
    const violet = sprite('rgba(196,181,253,1)', 32);
    for (let i = 0; i < 44; i++) {
      const age = lifeAt(t, 1 + Math.floor(rnd() * 2), rnd());
      const ph = rnd();
      const x = c + (rnd() * 2 - 1) * R1 * 0.9 + Math.sin(TAU * (age + ph)) * 6 * k;
      const y = c + R1 * 1.0 - age * R1 * (1.2 + rnd() * 0.7);
      const s = (0.7 + rnd() * 1.3) * k;
      ctx.globalAlpha = Math.sin(Math.PI * age) * (0.4 + rnd() * 0.4);
      ctx.drawImage(rnd() < 0.5 ? white : violet, x - s * 3, y - s * 3, s * 6, s * 6);
    }
    ctx.restore();
  },
});

const DEG = Math.PI / 180;

/** Sky and lavender crystal: shade (0 away from the light .. 1 toward it) → colour. */
const HUES = {
  sky: [[0, 23, 37, 110, 1], [0.3, 37, 99, 235, 1], [0.62, 147, 197, 253, 1], [1, 248, 250, 252, 1]],
  lav: [[0, 40, 28, 110, 1], [0.3, 99, 102, 241, 1], [0.62, 196, 181, 253, 1], [1, 250, 245, 255, 1]],
};

/**
 * Every crystal on the diadem (design units, a 512 canvas). a: where on the ring in degrees (-90 the
 * top); len, w: its size; base: its foot from the ring's outer edge; cut: its shape.
 */
const JEWELS = (() => {
  const list = [];
  // Round the sides and the bottom: small kite-cut stones, sky and lavender in turn.
  const n = 14;
  for (let i = 0; i < n; i++) {
    const off = 66 + (i * (294 - 66)) / (n - 1); // degrees clockwise from the top
    if (Math.abs(off - 180) < 1) continue;
    list.push({ a: -90 + off, len: 16, w: 10, base: -6, hue: i % 2 ? 'sky' : 'lav', cut: 'kite' });
  }
  // The drop at the bottom.
  list.push({ a: 90, len: 29, w: 14, base: -8, hue: 'sky', cut: 'kite', big: true, drop: true });
  // The diadem: stones stepping up to the jewel.
  for (const [off, len, w, hue] of [[54, 19, 11, 'sky'], [41, 25, 13, 'lav'], [28, 32, 15, 'sky'], [15, 39, 17, 'lav']]) {
    for (const side of [-1, 1]) list.push({ a: -90 + side * off, len, w, base: -8, hue, cut: 'kite', big: true });
  }
  // The jewel.
  list.push({ a: -90, len: 51, w: 27, base: -11, hue: 'sky', cut: 'point', big: true, jewel: true });
  return list;
})();

/** How brightly the travelling light catches something at angle a (degrees) right now. */
const catchAt = (t, a, sharp = 10, lag = 0) => Math.pow(Math.max(0, Math.cos(TAU * (t - 0.03 - lag - (a + 90) / 360))), sharp);

function backGlow(ctx, t, { S, c, k, R1 }) {
  const pulse = 0.88 + 0.12 * wave(t, 1);
  const g = ctx.createRadialGradient(c, c - 10 * k, R1, c, c - 10 * k, c);
  g.addColorStop(0, 'rgba(165,180,252,0)');
  g.addColorStop(0.18, `rgba(165,180,252,${0.46 * pulse})`);
  g.addColorStop(0.55, `rgba(99,102,241,${0.2 * pulse})`);
  g.addColorStop(1, 'rgba(67,56,202,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
}

/**
 * Divine light behind the ring: long and short rays in turn, turning slowly (one pair's width per loop,
 * so the loop closes), a fainter set turning the other way so the light shimmers where they cross.
 */
function rays(ctx, t, o) {
  const { c, k, R2 } = o;
  const n = 36;
  const step = TAU / n;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const set = (rot, alpha, tint, lens) => {
    for (let i = 0; i < n; i++) {
      const a = i * step + rot;
      // Longer toward the top: a glory over the jewel.
      const up = 0.5 - 0.5 * Math.sin(a);
      const len = lens[i % 2] * (0.72 + 0.4 * up) * k;
      const r0 = R2 - 6 * k;
      const r1 = R2 + len;
      const g = ctx.createRadialGradient(c, c, r0, c, c, r1);
      // (Shimmer by where the ray is, not which ray it is: the set turns, and the loop must close.)
      const al = alpha * (0.7 + 0.3 * wave(t, 1, (a / TAU) * 5)) * (0.3 + 0.7 * up);
      g.addColorStop(0, `rgba(${tint},${al})`);
      g.addColorStop(0.4, `rgba(${tint},${al * 0.5})`);
      g.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = g;
      for (const half of [0.5, 0.34, 0.2, 0.1]) {
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(a - step * half * 0.5) * r0, c + Math.sin(a - step * half * 0.5) * r0);
        ctx.lineTo(c + Math.cos(a - step * half) * r1, c + Math.sin(a - step * half) * r1);
        ctx.lineTo(c + Math.cos(a + step * half) * r1, c + Math.sin(a + step * half) * r1);
        ctx.lineTo(c + Math.cos(a + step * half * 0.5) * r0, c + Math.sin(a + step * half * 0.5) * r0);
        ctx.closePath();
        ctx.fill();
      }
    }
  };
  set(t * step * 2, 0.22, '224,231,255', [42, 27]);
  set(-t * step * 2 + step * 0.5, 0.14, '196,181,253', [32, 38]);
  ctx.restore();
}

/** A silver wire along a path: dark edge, metal, a bright line down its back. */
function wire(ctx, path, w, k) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  path();
  ctx.lineWidth = w + 2 * k;
  ctx.strokeStyle = '#0F172A';
  ctx.stroke();
  path();
  ctx.lineWidth = w;
  ctx.strokeStyle = '#A8B4C6';
  ctx.stroke();
  path();
  ctx.lineWidth = w * 0.42;
  ctx.strokeStyle = '#F8FAFC';
  ctx.stroke();
}

/** A small silver leaf: its foot at the origin, pointing along +x. */
function leaf(ctx, len, w) {
  const g = ctx.createLinearGradient(0, -w, 0, w);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.5, '#B6C2D4');
  g.addColorStop(1, '#475569');
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.45, -w, len, 0);
  ctx.quadraticCurveTo(len * 0.45, w, 0, 0);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = '#0F172A';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(len * 0.1, 0);
  ctx.lineTo(len * 0.86, 0);
  ctx.lineWidth = 0.6;
  ctx.strokeStyle = 'rgba(15,23,42,0.55)';
  ctx.stroke();
}

/** A seed pearl: cool white with a lavender shadow. */
function pearl(ctx, x, y, r, glow = 0) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.45, '#E0E7FF');
  g.addColorStop(0.85, '#8B8FD9');
  g.addColorStop(1, '#3F3D8F');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(0.7, r * 0.22);
  ctx.strokeStyle = '#0F172A';
  ctx.stroke();
  if (glow > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, glow);
    ctx.drawImage(sprite('rgba(224,231,255,1)', 32), x - r * 3, y - r * 3, r * 6, r * 6);
    ctx.restore();
  }
}

/**
 * The silverwork behind the ring: scallops of wire from stone to stone round the sides and bottom, a
 * seed pearl at the top of each; and between the diadem's stones, slender points tipped with pearls.
 */
function filigree(ctx, t, o) {
  const { c, k, R2 } = o;
  const side = JEWELS.filter((j) => !j.big || j.drop).map((j) => j.a).sort((p, q) => p - q);
  // Scallops: from each stone to the next (the two ends join the diadem's lowest stones).
  const stops = [-90 + 54, ...side, 270 - 54];
  for (let i = 0; i < stops.length - 1; i++) {
    const a0 = stops[i] * DEG;
    const a1 = stops[i + 1] * DEG;
    const am = (a0 + a1) / 2;
    const [x0, y0] = polar(c, c, R2 - 1 * k, a0 + 2.2 * DEG);
    const [x1, y1] = polar(c, c, R2 - 1 * k, a1 - 2.2 * DEG);
    const [cx, cy] = polar(c, c, R2 + 21 * k, am);
    wire(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
    }, 2 * k, k);
    // A smaller scallop inside it, and a pearl riding the top of the outer one.
    const [ix, iy] = polar(c, c, R2 + 9 * k, am);
    const [jx0, jy0] = polar(c, c, R2 - 1 * k, a0 + 4.6 * DEG);
    const [jx1, jy1] = polar(c, c, R2 - 1 * k, a1 - 4.6 * DEG);
    wire(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(jx0, jy0);
      ctx.quadraticCurveTo(ix, iy, jx1, jy1);
    }, 1.2 * k, k * 0.7);
    const [px, py] = polar(c, c, R2 + 11.6 * k, am);
    pearl(ctx, px, py, 2.9 * k, catchAt(t, am / DEG, 8) * 0.9);
  }
  // A pair of silver leaves spread behind each small stone, and behind the drop.
  for (const j of JEWELS) {
    if (j.big && !j.drop) continue;
    const [lx, ly] = polar(c, c, R2 - 1 * k, j.a * DEG);
    for (const sd of [-1, 1]) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate((j.a + sd * (j.drop ? 50 : 46)) * DEG);
      ctx.scale(k, k * sd);
      leaf(ctx, j.drop ? 17 : 12.5, j.drop ? 4.4 : 3.6);
      ctx.restore();
    }
  }
  // The diadem's points: a tapering silver spike with a pearl on its tip, between each pair of stones.
  for (const [off, h] of [[47.5, 14], [34.5, 20], [21.5, 26], [7.8, 31]]) {
    for (const sd of [-1, 1]) {
      const a = (-90 + sd * off) * DEG;
      const [bx, by] = polar(c, c, R2 - 2 * k, a);
      const [tx, ty] = polar(c, c, R2 + h * k, a);
      const nx = -Math.sin(a) * 2.6 * k;
      const ny = Math.cos(a) * 2.6 * k;
      const g = ctx.createLinearGradient(bx - nx, by - ny, bx + nx, by + ny);
      g.addColorStop(0, '#F8FAFC');
      g.addColorStop(0.5, '#A8B4C6');
      g.addColorStop(1, '#475569');
      ctx.beginPath();
      ctx.moveTo(bx - nx, by - ny);
      ctx.lineTo(tx, ty);
      ctx.lineTo(bx + nx, by + ny);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 1 * k;
      ctx.strokeStyle = '#0F172A';
      ctx.stroke();
      pearl(ctx, tx, ty, (2.6 + h * 0.035) * k, catchAt(t, a / DEG, 8) * 0.9);
    }
  }
}

/**
 * The diadem's body: a crescent of deep indigo enamel rising from the ring toward the top, edged in
 * silver wire (the stones stand on it), small pale panes set in it between them.
 */
function crest(ctx, t, o) {
  const { c, k, R2 } = o;
  const span = 63;
  const rise = (off) => 15 * Math.pow(Math.cos((off / span) * (Math.PI / 2)), 0.8) * k;
  const edge = (lift) => {
    ctx.beginPath();
    for (let off = -span; off <= span; off += 1.5) {
      const [x, y] = polar(c, c, R2 + 0.6 * k + rise(off) * lift, (-90 + off) * DEG);
      if (off === -span) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  };
  edge(1);
  for (let off = span; off >= -span; off -= 1.5) {
    const [x, y] = polar(c, c, R2 + 0.6 * k, (-90 + off) * DEG);
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(c, c, R2, c, c, R2 + 16 * k);
  g.addColorStop(0, '#0B0A26');
  g.addColorStop(0.3, '#2A2780');
  g.addColorStop(0.72, '#4F46E5');
  g.addColorStop(1, '#312E81');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.3 * k;
  ctx.strokeStyle = '#0F172A';
  ctx.stroke();
  // Deep enamel, a soft light in it, and a silver wire along its top edge.
  edge(0.6);
  ctx.lineWidth = 1.6 * k;
  ctx.strokeStyle = 'rgba(165,180,252,0.35)';
  ctx.stroke();
  wire(ctx, () => edge(1), 2.2 * k, k);
  // Enamel panes between the stones.
  for (const off of [47.5, 34.5, 21.5, 7.8]) {
    for (const sd of [-1, 1]) {
      const a = (-90 + sd * off) * DEG;
      const h = rise(off) / k;
      if (h < 7) continue;
      const [x, y] = polar(c, c, R2 + 0.6 * k + h * 0.42 * k, a);
      const hit = catchAt(t, a / DEG, 8);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.27 * k);
      ctx.lineTo(2.6 * k, 0);
      ctx.lineTo(0, h * 0.27 * k);
      ctx.lineTo(-2.6 * k, 0);
      ctx.closePath();
      ctx.fillStyle = ramp(HUES.sky, 0.66 + 0.34 * hit);
      ctx.fill();
      ctx.lineWidth = 0.9 * k;
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();
      ctx.restore();
    }
  }
}

/** The ring: polished silver over a band of indigo enamel, a sheen travelling round, cut marks along it. */
function ring(ctx, t, o) {
  const { c, k, R1, R2 } = o;
  const band = (a, b) => {
    ctx.beginPath();
    ctx.arc(c, c, b, 0, TAU);
    ctx.arc(c, c, a, 0, TAU, true);
    ctx.closePath();
  };
  const Rm = R1 + (R2 - R1) * 0.36;
  const metal = (a, b, stops) => {
    const g = ctx.createRadialGradient(c, c, a, c, c, b);
    stops.forEach(([at, col]) => g.addColorStop(at, col));
    band(a, b);
    ctx.fillStyle = g;
    ctx.fill();
  };
  metal(Rm, R2, [[0, '#1E293B'], [0.14, '#64748B'], [0.4, '#E2E8F0'], [0.54, '#FFFFFF'], [0.68, '#CBD5E1'], [0.86, '#64748B'], [1, '#1E293B']]);
  metal(R1, Rm, [[0, '#0F0E2E'], [0.4, '#3730A3'], [0.6, '#818CF8'], [0.78, '#4338CA'], [1, '#15133A']]);
  ctx.save();
  band(R1, R2);
  ctx.clip();
  // Light from the top left; shade, faintly violet, at the bottom right.
  const lit = ctx.createConicGradient(-Math.PI * 0.75, c, c);
  lit.addColorStop(0, 'rgba(255,255,255,0.45)');
  lit.addColorStop(0.18, 'rgba(255,255,255,0)');
  lit.addColorStop(0.5, 'rgba(30,27,75,0.5)');
  lit.addColorStop(0.82, 'rgba(255,255,255,0)');
  lit.addColorStop(1, 'rgba(255,255,255,0.45)');
  ctx.fillStyle = lit;
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  // Silver mirrors its surroundings: soft bright and dark streaks round the band.
  const mirror = ctx.createConicGradient(0, c, c);
  for (let i = 0; i <= 16; i++) mirror.addColorStop(i / 16, i % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.16)');
  ctx.fillStyle = mirror;
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  // The sheen, once round per loop, a fainter one opposite it.
  const sheen = ctx.createConicGradient(TAU * t - Math.PI / 2, c, c);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.03, 'rgba(255,255,255,0.95)');
  sheen.addColorStop(0.075, 'rgba(224,231,255,0)');
  sheen.addColorStop(0.5, 'rgba(224,231,255,0)');
  sheen.addColorStop(0.53, 'rgba(224,231,255,0.45)');
  sheen.addColorStop(0.57, 'rgba(224,231,255,0)');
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
  arc(R2 - 1.6 * k, 'rgba(255,255,255,0.8)', 1.3 * k);
  arc(Rm + 1.3 * k, 'rgba(241,245,249,0.6)', 1.1 * k);
  arc(Rm, 'rgba(10,12,32,0.85)', 1.4 * k);
  arc(R1 + 1.4 * k, 'rgba(199,210,254,0.5)', 1 * k);
  arc(R2 + 0.8 * k, 'rgba(10,12,32,0.85)', 1.8 * k);
  arc(R1 - 0.4 * k, 'rgba(10,12,32,0.9)', 1.6 * k);
  // Cut marks round the silver: a small lozenge and two dots, again and again; the light runs through them.
  const mid = (Rm + R2) / 2;
  const n = 40;
  for (let i = 0; i < n; i++) {
    const deg = (i / n) * 360 - 90 + 180 / n;
    const hit = catchAt(t, deg, 10);
    const [x, y] = polar(c, c, mid, deg * DEG);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(deg * DEG + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-3.6 * k, 0);
    ctx.lineTo(0, -2.1 * k);
    ctx.lineTo(3.6 * k, 0);
    ctx.lineTo(0, 2.1 * k);
    ctx.closePath();
    ctx.fillStyle = `rgba(${lerp(79, 255, hit) | 0},${lerp(70, 255, hit) | 0},${lerp(229, 255, hit) | 0},${0.8 + 0.2 * hit})`;
    ctx.fill();
    ctx.lineWidth = 0.7 * k;
    ctx.strokeStyle = 'rgba(15,23,42,0.7)';
    ctx.stroke();
    ctx.fillStyle = 'rgba(51,65,85,0.75)';
    for (const dx of [-6.6, 6.6]) {
      ctx.beginPath();
      ctx.arc(dx * k, 0, 0.9 * k, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    if (hit > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = hit * 0.9;
      const s = 6 * k;
      ctx.drawImage(sprite('rgba(165,180,252,1)', 32), x - s, y - s, s * 2, s * 2);
      ctx.restore();
    }
  }
}

/** Milgrain: a row of tiny silver beads along the ring's outer edge, as on fine jewellery. */
function milgrain(ctx, t, o) {
  const { c, k, R2 } = o;
  const n = 250;
  const r = 1.55 * k;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const [x, y] = polar(c, c, R2 + 1.1 * k, a);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.78, 0, TAU);
    ctx.fillStyle = '#B6C2D4';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - r * 0.25, y - r * 0.3, r * 0.36, 0, TAU);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }
}

/** The facets of a cut, in a stone's own frame (foot at the origin, pointing along +x; half-width 1 = hw). */
function facets(cut, len, hw) {
  if (cut === 'point') {
    // The jewel: a long six-sided crystal. Outline, then a table inside it, then the facets between.
    const O = [[0, 0], [len * 0.2, -hw], [len * 0.66, -hw], [len, 0], [len * 0.66, hw], [len * 0.2, hw]];
    const T = [[len * 0.17, 0], [len * 0.3, -hw * 0.46], [len * 0.6, -hw * 0.46], [len * 0.8, 0], [len * 0.6, hw * 0.46], [len * 0.3, hw * 0.46]];
    const f = [];
    for (let i = 0; i < 6; i++) f.push([O[i], O[(i + 1) % 6], T[(i + 1) % 6], T[i]]);
    // The table, split along its length and across: four panes.
    const m = [len * 0.46, 0];
    f.push([T[0], T[1], T[2], m], [T[2], T[3], m], [T[3], T[4], m], [T[4], T[5], T[0], m]);
    return { outline: O, f, table: 6 };
  }
  // A kite: a short pavilion at the foot, a long crown to the tip.
  const O = [[0, 0], [len * 0.36, -hw], [len, 0], [len * 0.36, hw]];
  const T = [[len * 0.17, 0], [len * 0.38, -hw * 0.42], [len * 0.7, 0], [len * 0.38, hw * 0.42]];
  const f = [];
  for (let i = 0; i < 4; i++) f.push([O[i], O[(i + 1) % 4], T[(i + 1) % 4], T[i]]);
  f.push([T[0], T[1], T[2]], [T[0], T[2], T[3]]);
  return { outline: O, f, table: 4 };
}

/** One set crystal: its claws, its facets (each shaded by where it faces, each flashing in its turn), its glow. */
function jewel(ctx, t, o, j, gemColor) {
  const { c, k, R2 } = o;
  const dir = j.a * DEG;
  const [x, y] = polar(c, c, R2 + j.base * k, dir);
  const len = j.len * k;
  const hw = (j.w * k) / 2;
  const shape = facets(j.cut, len, hw);
  const stops = HUES[j.hue];
  // The light passing round the ring, then two flashes of its own.
  const own = seeded(Math.round((j.a + 400) * 7.3));
  const ph1 = own();
  const ph2 = own();
  const sweep = catchAt(t, j.a, 6);
  // A halo of its own colour.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = (j.jewel ? 0.6 : 0.4) + 0.3 * sweep + 0.1 * wave(t, 2, ph1);
  const gs = len * (j.jewel ? 1.15 : 1.25);
  const [gx, gy] = polar(c, c, R2 + j.base * k + len * 0.5, dir);
  ctx.drawImage(sprite(j.hue === 'sky' ? 'rgba(125,170,255,1)' : 'rgba(167,139,250,1)', 64), gx - gs, gy - gs, gs * 2, gs * 2);
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(dir);
  ctx.lineJoin = 'round';
  // Claws: silver wire hugging the stone's foot.
  const foot = shape.outline;
  const last = foot.length - 1;
  wire(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(lerp(foot[0][0], foot[1][0], 0.86), lerp(foot[0][1], foot[1][1], 0.96));
    ctx.lineTo(foot[0][0] - 1.5 * k, 0);
    ctx.lineTo(lerp(foot[0][0], foot[last][0], 0.86), lerp(foot[0][1], foot[last][1], 0.96));
  }, (j.jewel ? 2.8 : j.big ? 2 : 1.5) * k, k * 0.8);
  // Facets.
  const cx = len * 0.45;
  shape.f.forEach((poly, i) => {
    let mx = 0;
    let my = 0;
    for (const p of poly) {
      mx += p[0] / poly.length;
      my += p[1] / poly.length;
    }
    // Which way the facet faces, in the canvas: toward the light (top left) is bright.
    const nx = mx - cx;
    const ny = my;
    const nl = Math.hypot(nx, ny) || 1;
    const wx = (nx * Math.cos(dir) - ny * Math.sin(dir)) / nl;
    const wy = (nx * Math.sin(dir) + ny * Math.cos(dir)) / nl;
    const facing = (-wx - wy) * 0.7071;
    const isTable = i >= shape.table;
    let shade = isTable ? 0.44 + 0.1 * facing + (i % 2 ? 0.07 : -0.05) : 0.42 + 0.3 * facing;
    // The light runs from facet to facet.
    const flash =
      Math.pow(Math.max(0, Math.cos(TAU * (t - 0.03 - (j.a + 90) / 360 - i * 0.022))), 14) * 0.75 +
      Math.pow(Math.max(0, wave(t, 2, ph1 + i * 0.09)), 16) * 0.5 +
      Math.pow(Math.max(0, wave(t, 3, ph2 - i * 0.13)), 20) * 0.35;
    shade = clamp01(shade + flash * 0.6);
    ctx.beginPath();
    poly.forEach((p, n) => (n ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    ctx.fillStyle = ramp(stops, shade);
    ctx.fill();
    ctx.lineWidth = 0.6 * k;
    ctx.strokeStyle = `rgba(255,255,255,${isTable ? 0.3 : 0.42})`;
    ctx.stroke();
  });
  // Depth: the whole stone is brighter toward the light and deeper away from it, with a streak of
  // reflection lying across it.
  ctx.save();
  ctx.beginPath();
  shape.outline.forEach((p, n) => (n ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  ctx.clip();
  // The light's direction in the stone's own frame.
  const lx = -0.7071 * Math.cos(dir) - 0.7071 * Math.sin(dir);
  const ly = 0.7071 * Math.sin(dir) - 0.7071 * Math.cos(dir);
  const span = Math.max(len * 0.5, hw);
  const dg = ctx.createLinearGradient(cx + lx * span, ly * span, cx - lx * span, -ly * span);
  dg.addColorStop(0, 'rgba(255,255,255,0.34)');
  dg.addColorStop(0.45, 'rgba(255,255,255,0)');
  dg.addColorStop(1, 'rgba(20,18,70,0.42)');
  ctx.fillStyle = dg;
  ctx.fillRect(-len, -len * 2, len * 3, len * 4);
  const sx = cx + lx * span * 0.28;
  const sy = ly * span * 0.28;
  const sg = ctx.createLinearGradient(sx + lx * span * 0.16, sy + ly * span * 0.16, sx - lx * span * 0.16, sy - ly * span * 0.16);
  sg.addColorStop(0, 'rgba(255,255,255,0)');
  sg.addColorStop(0.5, `rgba(255,255,255,${0.3 + 0.3 * sweep})`);
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(-len, -len * 2, len * 3, len * 4);
  ctx.restore();
  // A tint from the card's gem colour, if one is given, on the jewel only.
  if (j.jewel && gemColor) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = gemColor;
    ctx.beginPath();
    shape.outline.forEach((p, n) => (n ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.fill();
    ctx.restore();
  }
  // Outline, and a glint on the table toward the light.
  ctx.beginPath();
  shape.outline.forEach((p, n) => (n ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  ctx.lineWidth = (j.big ? 1.05 : 0.9) * k;
  ctx.strokeStyle = '#141238';
  ctx.stroke();
  ctx.restore();
  const [hx, hy] = polar(c, c, R2 + j.base * k + len * 0.5, dir);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(hx - hw * 0.3, hy - hw * 0.34, hw * 0.2, hw * 0.1, -0.7, 0, TAU);
  ctx.fill();
}

/** The jewel's mount: silver scrolls curling out along the ring from its foot, a pearl in each curl. */
function mount(ctx, t, o) {
  const { c, k, R2 } = o;
  ctx.save();
  ctx.translate(c, c - R2);
  ctx.scale(k, k);
  for (const s of [-1, 1]) {
    wire(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(s * 7, 6);
      ctx.bezierCurveTo(s * 13, -3, s * 22, -9, s * 27.5, -4.5);
      ctx.bezierCurveTo(s * 31, -1, s * 28, 4.5, s * 24, 3);
      ctx.bezierCurveTo(s * 21.5, 2, s * 22, -1.5, s * 24.6, -1.6);
    }, 2.4, 1);
    wire(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(s * 8, 9);
      ctx.bezierCurveTo(s * 15, 4, s * 19, 6, s * 21, 9);
    }, 1.6, 0.8);
  }
  // A silver collar across the jewel's foot, a row of three small stones in it.
  const g = ctx.createLinearGradient(0, 2, 0, 12);
  g.addColorStop(0, '#F8FAFC');
  g.addColorStop(0.45, '#A8B4C6');
  g.addColorStop(1, '#334155');
  ctx.beginPath();
  ctx.moveTo(-9.5, 3.5);
  ctx.quadraticCurveTo(0, 0.5, 9.5, 3.5);
  ctx.lineTo(7, 12.5);
  ctx.quadraticCurveTo(0, 15.5, -7, 12.5);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#0F172A';
  ctx.stroke();
  for (const [dx, r] of [[-4.6, 1.5], [0, 2], [4.6, 1.5]]) {
    const tw = Math.pow(Math.max(0, wave(t, 2, dx * 0.07)), 6);
    ctx.beginPath();
    ctx.arc(dx, 8 + Math.abs(dx) * 0.12, r, 0, TAU);
    ctx.fillStyle = ramp(HUES.lav, 0.45 + 0.5 * tw);
    ctx.fill();
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = '#141238';
    ctx.stroke();
  }
  ctx.restore();
}

/** A four-pointed flare with long thin arms. */
function flare(ctx, x, y, r, alpha, tint = 'rgba(224,231,255,1)') {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(sprite(tint, 32), x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
  ctx.translate(x, y);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r * 1.25);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r * 1.25);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.fill();
  ctx.restore();
}

/** Flares: on each crystal as the light catches it, and a glory that breathes over the jewel. */
function flares(ctx, t, o) {
  const { c, k, R2 } = o;
  for (const j of JEWELS) {
    const own = seeded(Math.round((j.a + 400) * 7.3));
    const ph1 = own();
    const hit = catchAt(t, j.a, 12) + Math.pow(Math.max(0, wave(t, 2, ph1 + 0.1)), 18) * 0.7;
    const [x, y] = polar(c, c, R2 + (j.base + j.len * (j.jewel ? 0.62 : 0.66)) * k, j.a * DEG);
    flare(ctx, x - j.w * 0.14 * k, y - j.w * 0.14 * k, (4 + j.len * 0.22) * k, hit, j.hue === 'sky' ? 'rgba(191,219,254,1)' : 'rgba(221,214,254,1)');
  }
  // The jewel keeps a small star of light at its heart.
  const [jx, jy] = polar(c, c, R2 + 13 * k, -90 * DEG);
  flare(ctx, jx - 3 * k, jy - 4 * k, (5.5 + 1.5 * wave(t, 2)) * k, 0.4 + 0.2 * wave(t, 2, 0.1));
}

/** Motes of light rising past the ring. */
function motes(ctx, t, o) {
  const rnd = seeded(29);
  const white = sprite('rgba(248,250,252,1)', 32);
  const violet = sprite('rgba(196,181,253,1)', 32);
  const sky = sprite('rgba(147,197,253,1)', 32);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 64; i++) {
    const a = TAU * rnd();
    const r0 = o.R1 + (4 + rnd() * 44) * o.k;
    const phase = rnd();
    const age = lifeAt(t, 1 + Math.floor(rnd() * 2), phase);
    const [x0, y0] = polar(o.c, o.c, r0, a);
    const rise = (18 + rnd() * 26) * o.k;
    const x = x0 + Math.sin(TAU * (age + phase)) * 4 * o.k;
    const y = y0 + rise * 0.5 - rise * age;
    const s = (rnd() < 0.22 ? 1.2 + rnd() * 0.8 : 0.5 + rnd() * 0.6) * o.k;
    const pick = rnd();
    ctx.globalAlpha = Math.sin(Math.PI * age) * (0.55 + 0.45 * Math.sin(TAU * (age * 3 + phase)));
    ctx.drawImage(pick < 0.5 ? white : pick < 0.78 ? violet : sky, x - s * 3, y - s * 3, s * 6, s * 6);
  }
  ctx.restore();
}
})();
