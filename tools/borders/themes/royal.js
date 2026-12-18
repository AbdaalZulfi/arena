// Royal: the season champion's border, the one gold border in the app. A heavy ring of polished gold over
// a twisted gold rope; a laurel wreath climbs both sides from a ruby at the bottom; a jewelled crown sits
// on top. Sun rays turn slowly behind it, a strong sheen travels the gold (each leaf flashing as it
// passes), and gold dust drifts up.

(() => {
registerTheme({
  id: 'royal',
  name: 'Royal',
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
    sunRays(ctx, t, o);
    wreath(ctx, t, o);
    ring(ctx, t, o);
    knot(ctx, t, { ...o, color: opts.gem ?? '#DC2626' });
    crown(ctx, t, o);
    sparkles(ctx, t, o);
    dust(ctx, t, o);
    clearFace(ctx, c, c, R1, 0.5);
    fadeToEdge(ctx, 0.94);
  },
  /** Behind initials when there's no photo: a dark gilt hall, a slow sunburst, gold dust rising. */
  inner(ctx, t) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    const k = S / 512;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R1, 0, TAU);
    ctx.clip();
    const g = ctx.createRadialGradient(c, c - R1 * 0.15, R1 * 0.1, c, c, R1 * 1.05);
    g.addColorStop(0, '#5E2E0A');
    g.addColorStop(0.55, '#341705');
    g.addColorStop(1, '#140802');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // The sunburst: wide and narrow rays in turn, one pair's width per loop.
    ctx.globalCompositeOperation = 'lighter';
    const n = 20;
    const step = TAU / n;
    for (let i = 0; i < n; i++) {
      const a = i * step + t * step * 2;
      const half = step * (i % 2 ? 0.16 : 0.3);
      const al = (i % 2 ? 0.07 : 0.05) * (0.75 + 0.25 * wave(t, 1, (a / TAU) * 3));
      const gr = ctx.createRadialGradient(c, c, R1 * 0.2, c, c, R1);
      gr.addColorStop(0, 'rgba(252,211,77,0)');
      gr.addColorStop(0.5, `rgba(252,211,77,${al * 0.6})`);
      gr.addColorStop(1, `rgba(245,158,11,${al * 1.7})`);
      ctx.fillStyle = gr;
      // A soft ray: a narrow wedge inside a wider one.
      for (const w of [1, 0.55]) {
        ctx.beginPath();
        ctx.moveTo(c, c);
        ctx.lineTo(c + Math.cos(a - half * w) * R1, c + Math.sin(a - half * w) * R1);
        ctx.lineTo(c + Math.cos(a + half * w) * R1, c + Math.sin(a + half * w) * R1);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Gold light at the rim, breathing.
    const rim = ctx.createRadialGradient(c, c, R1 * 0.62, c, c, R1);
    rim.addColorStop(0, 'rgba(245,158,11,0)');
    rim.addColorStop(1, `rgba(245,158,11,${0.3 + 0.08 * wave(t, 1)})`);
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, S, S);
    // Gold dust rising.
    const rnd = seeded(47);
    const pale = sprite('rgba(254,243,199,1)', 32);
    const gold = sprite('rgba(252,191,73,1)', 32);
    for (let i = 0; i < 52; i++) {
      const age = lifeAt(t, 1 + Math.floor(rnd() * 2), rnd());
      const ph = rnd();
      const x = c + (rnd() * 2 - 1) * R1 * 0.9 + Math.sin(TAU * (age + ph)) * 6 * k;
      const y = c + R1 - age * R1 * (1.1 + rnd() * 0.8);
      const s = (0.7 + rnd() * 1.4) * k;
      ctx.globalAlpha = Math.sin(Math.PI * age) * (0.45 + 0.4 * Math.sin(TAU * (age * 4 + ph)));
      ctx.drawImage(rnd() < 0.5 ? pale : gold, x - s * 3, y - s * 3, s * 6, s * 6);
    }
    ctx.restore();
  },
});

const DEG = Math.PI / 180;

/** How brightly the travelling sheen lights something at angle a (degrees) right now. */
const sheenAt = (t, a, sharp = 10) => Math.pow(Math.max(0, Math.cos(TAU * (t - 0.035 - (a + 90) / 360))), sharp);

function backGlow(ctx, t, { S, c, k, R1 }) {
  const pulse = 0.88 + 0.12 * wave(t, 1);
  const g = ctx.createRadialGradient(c, c - 8 * k, R1, c, c - 8 * k, c);
  g.addColorStop(0, 'rgba(252,191,73,0)');
  g.addColorStop(0.18, `rgba(252,191,73,${0.5 * pulse})`);
  g.addColorStop(0.55, `rgba(217,119,6,${0.24 * pulse})`);
  g.addColorStop(1, 'rgba(146,64,14,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
}

/**
 * The sun behind the ring: long and short rays in turn, turning slowly (one pair's width per loop, so
 * the loop closes); a fainter set turns the other way, so the light shimmers where they cross.
 */
function sunRays(ctx, t, o) {
  const { c, k, R2 } = o;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const set = (n, rot, alpha, tint, lens) => {
    const step = TAU / n;
    for (let i = 0; i < n; i++) {
      const a = i * step + rot * step * 2;
      const len = lens[i % 2] * k;
      const r0 = R2 - 6 * k;
      const r1 = R2 + len;
      const g = ctx.createRadialGradient(c, c, r0, c, c, r1);
      // (Shimmer by where the ray is, not which ray it is: the set turns, and the loop must close.)
      const al = alpha * (0.72 + 0.28 * wave(t, 1, (a / TAU) * 5));
      g.addColorStop(0, `rgba(${tint},${al})`);
      g.addColorStop(0.45, `rgba(${tint},${al * 0.55})`);
      g.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = g;
      // A sharp ray inside a soft one: pointed, like a sun on a coat of arms.
      for (const half of [0.5, 0.42, 0.34, 0.26, 0.18]) {
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(a - step * half) * r0, c + Math.sin(a - step * half) * r0);
        ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
        ctx.lineTo(c + Math.cos(a + step * half) * r0, c + Math.sin(a + step * half) * r0);
        ctx.closePath();
        ctx.fill();
      }
    }
  };
  set(36, t, 0.15, '252,211,77', [46, 30]);
  set(36, -t + 0.25, 0.09, '245,158,11', [36, 42]);
  ctx.restore();
}

/**
 * A laurel leaf: its foot at the origin, pointing along +x. Deep gold at the foot to pale at the tip, the
 * half toward the light brighter, a vein down the middle; hit (0..1) is the sheen passing over it.
 */
function laurel(ctx, len, w, hit) {
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.22, -w, len * 0.68, -w * 0.9, len, 0);
    ctx.bezierCurveTo(len * 0.68, w * 0.9, len * 0.22, w, 0, 0);
    ctx.closePath();
  };
  const g = ctx.createLinearGradient(0, 0, len, 0);
  g.addColorStop(0, '#78350F');
  g.addColorStop(0.18, '#D97706');
  g.addColorStop(0.45, '#F59E0B');
  g.addColorStop(0.75, '#FCD34D');
  g.addColorStop(1, '#FEF3C7');
  outline();
  ctx.fillStyle = g;
  ctx.fill();
  // The far half lies in shade; the near half carries a soft highlight.
  ctx.save();
  outline();
  ctx.clip();
  const sh = ctx.createLinearGradient(0, -w, 0, w);
  sh.addColorStop(0, 'rgba(255,251,235,0.42)');
  sh.addColorStop(0.46, 'rgba(255,251,235,0.05)');
  sh.addColorStop(0.54, 'rgba(120,53,15,0.26)');
  sh.addColorStop(1, 'rgba(92,40,6,0.5)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, -w, len, w * 2);
  // Side veins, faint.
  ctx.strokeStyle = 'rgba(120,53,15,0.4)';
  ctx.lineWidth = Math.max(0.6, len * 0.02);
  for (let b = 1; b <= 5; b++) {
    const x = (len * b) / 6.4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + len * 0.12, -w * 0.9);
    ctx.moveTo(x, 0);
    ctx.lineTo(x + len * 0.12, w * 0.9);
    ctx.stroke();
  }
  if (hit > 0.02) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,247,214,${hit * 0.75})`;
    ctx.fillRect(0, -w, len, w * 2);
  }
  ctx.restore();
  outline();
  ctx.lineWidth = Math.max(0.9, len * 0.035);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#3B1503';
  ctx.stroke();
  // The midrib: a dark groove with a bright line beside it.
  ctx.beginPath();
  ctx.moveTo(len * 0.04, 0);
  ctx.lineTo(len * 0.95, 0);
  ctx.strokeStyle = 'rgba(92,40,6,0.75)';
  ctx.lineWidth = Math.max(0.8, len * 0.035);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(len * 0.1, -len * 0.022);
  ctx.lineTo(len * 0.93, -len * 0.012);
  ctx.strokeStyle = 'rgba(255,251,235,0.8)';
  ctx.lineWidth = Math.max(0.6, len * 0.022);
  ctx.stroke();
}

/** A small gold ball (a laurel berry, a crown's bead). */
function bead(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  g.addColorStop(0, '#FFFBEB');
  g.addColorStop(0.35, '#FCD34D');
  g.addColorStop(0.75, '#D97706');
  g.addColorStop(1, '#78350F');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(0.7, r * 0.24);
  ctx.strokeStyle = '#3B1503';
  ctx.stroke();
}

/** The wreath's leaves, in order from the bottom up, for one side (1: left, -1: right). */
const NODES = 22;
function wreathLeaves(t, o, side) {
  const list = [];
  for (let j = 0; j < NODES; j++) {
    const p = j / (NODES - 1);
    // Degrees round from the bottom: the branch starts beside the ruby and stops short of the crown.
    const off = lerp(9, 154, p);
    const a = 90 + side * off;
    // Small at the foot, full along the side, a little smaller again under the crown.
    const size = lerp(0.62, 1, smooth(clamp01(p / 0.3))) * lerp(1, 0.8, smooth(clamp01((p - 0.72) / 0.28)));
    const sway = 1.6 * wave(t, 1, (side < 0 ? 0.5 : 0) + p * 0.7);
    // The outer leaf splays away from the ring; the inner one lies closer along it.
    list.push({ a, row: 0, dir: a + side * (90 - 41 - sway), len: 35 * size, w: 9.6 * size, base: -1 });
    list.push({ a: a + side * 3.3, row: 1, dir: a + side * 3.3 + side * (90 - 15 - sway * 0.6), len: 30 * size, w: 8.4 * size, base: -2 });
  }
  return list;
}

/** The laurel wreath: a stem round the ring, two rows of leaves up each side, berries between them. */
function wreath(ctx, t, o) {
  const { c, k, R2 } = o;
  for (const side of [1, -1]) {
    const leaves = wreathLeaves(t, o, side);
    for (const row of [0, 1]) {
      for (const f of leaves) {
        if (f.row !== row) continue;
        const [x, y] = polar(c, c, R2 + f.base * k, f.a * DEG);
        const dir = f.dir * DEG;
        // The bright half turns toward the light (top left).
        const flip = Math.cos(dir) - Math.sin(dir) < 0 ? -1 : 1;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(dir);
        ctx.scale(1, flip);
        laurel(ctx, f.len * k, f.w * k, sheenAt(t, f.a, 8));
        ctx.restore();
      }
    }
    // Berries tucked between the leaves, every third pair.
    for (let j = 2; j < NODES - 1; j += 3) {
      const off = lerp(9, 154, j / (NODES - 1)) + 5;
      const [x, y] = polar(c, c, R2 + 5.5 * k, (90 + side * off) * DEG);
      bead(ctx, x, y, 3 * k);
    }
  }
}

/** The ring: polished gold over a band of twisted gold rope, a strong sheen travelling round it. */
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
  metal(Rm, R2, [[0, '#3B1503'], [0.14, '#B45309'], [0.34, '#F59E0B'], [0.5, '#FDE68A'], [0.6, '#FCD34D'], [0.8, '#D97706'], [1, '#451A03']]);
  metal(R1, Rm, [[0, '#2B1002'], [0.4, '#92400E'], [0.6, '#E08A0B'], [0.8, '#92400E'], [1, '#3B1503']]);
  // The rope: slanted strands round the inner band, a dark groove and a bright back to each.
  ctx.save();
  band(R1 + 0.6 * k, Rm - 0.6 * k);
  ctx.clip();
  const strands = 132;
  const rr = (R1 + Rm) / 2;
  const hl = (Rm - R1) * 0.72;
  for (let i = 0; i < strands; i++) {
    const a = (i / strands) * TAU;
    const [x, y] = polar(c, c, rr, a);
    const d = a + Math.PI / 2 + 0.95;
    const dx = Math.cos(d) * hl;
    const dy = Math.sin(d) * hl;
    ctx.beginPath();
    ctx.moveTo(x - dx, y - dy);
    ctx.lineTo(x + dx, y + dy);
    ctx.strokeStyle = 'rgba(59,21,3,0.75)';
    ctx.lineWidth = 1.5 * k;
    ctx.stroke();
    const [x2, y2] = polar(c, c, rr, a + (TAU / strands) * 0.5);
    ctx.beginPath();
    ctx.moveTo(x2 - dx * 0.7, y2 - dy * 0.7);
    ctx.lineTo(x2 + dx * 0.7, y2 + dy * 0.7);
    ctx.strokeStyle = 'rgba(254,243,199,0.5)';
    ctx.lineWidth = 1.1 * k;
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  band(R1, R2);
  ctx.clip();
  // Light from the top left; warm shade at the bottom right.
  const lit = ctx.createConicGradient(-Math.PI * 0.75, c, c);
  lit.addColorStop(0, 'rgba(255,247,214,0.34)');
  lit.addColorStop(0.18, 'rgba(255,247,214,0)');
  lit.addColorStop(0.5, 'rgba(59,21,3,0.5)');
  lit.addColorStop(0.82, 'rgba(255,247,214,0)');
  lit.addColorStop(1, 'rgba(255,247,214,0.34)');
  ctx.fillStyle = lit;
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  // Polished gold mirrors the room: soft bright and dark streaks round the band.
  const mirror = ctx.createConicGradient(0.4, c, c);
  for (let i = 0; i <= 12; i++) mirror.addColorStop(i / 12, i % 2 ? 'rgba(255,236,170,0.16)' : 'rgba(92,40,6,0.24)');
  ctx.fillStyle = mirror;
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  // The sheen: a broad bar of light once round per loop, a second, fainter, opposite it.
  const sheen = ctx.createConicGradient(TAU * t - Math.PI / 2, c, c);
  sheen.addColorStop(0, 'rgba(255,251,235,0)');
  sheen.addColorStop(0.035, 'rgba(255,253,245,1)');
  sheen.addColorStop(0.06, 'rgba(255,240,190,0.55)');
  sheen.addColorStop(0.11, 'rgba(255,236,170,0)');
  sheen.addColorStop(0.5, 'rgba(255,236,170,0)');
  sheen.addColorStop(0.53, 'rgba(255,246,214,0.6)');
  sheen.addColorStop(0.58, 'rgba(255,236,170,0)');
  sheen.addColorStop(1, 'rgba(255,251,235,0)');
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
  arc(R2 - 1.6 * k, 'rgba(255,247,214,0.7)', 1.3 * k);
  arc(Rm + 1.3 * k, 'rgba(254,243,199,0.6)', 1.1 * k);
  arc(Rm, 'rgba(43,16,2,0.85)', 1.4 * k);
  arc(R1 + 1.2 * k, 'rgba(252,211,77,0.5)', 1 * k);
  arc(R2 + 0.8 * k, 'rgba(43,16,2,0.9)', 1.8 * k);
  arc(R1 - 0.4 * k, 'rgba(43,16,2,0.9)', 1.6 * k);
  // Cut into the polished band: a lozenge and a pair of pips, again and again; the sheen fires each.
  const mid = (Rm + R2) / 2;
  const n = 36;
  for (let i = 0; i < n; i++) {
    const deg = (i / n) * 360 - 90 + 180 / n;
    const hit = sheenAt(t, deg, 10);
    const [x, y] = polar(c, c, mid, deg * DEG);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(deg * DEG + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-4 * k, 0);
    ctx.lineTo(0, -2.2 * k);
    ctx.lineTo(4 * k, 0);
    ctx.lineTo(0, 2.2 * k);
    ctx.closePath();
    ctx.fillStyle = `rgba(${lerp(120, 255, hit) | 0},${lerp(53, 251, hit) | 0},${lerp(15, 235, hit) | 0},${0.8 + 0.2 * hit})`;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4 * k, 0);
    ctx.lineTo(0, 2.2 * k);
    ctx.lineTo(4 * k, 0);
    ctx.strokeStyle = 'rgba(255,251,235,0.7)';
    ctx.lineWidth = 0.7 * k;
    ctx.stroke();
    ctx.fillStyle = 'rgba(120,53,15,0.8)';
    for (const dx of [-7.4, 7.4]) {
      ctx.beginPath();
      ctx.arc(dx * k, 0, 1 * k, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    if (hit > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = hit;
      const s = 7 * k;
      ctx.drawImage(sprite('rgba(255,214,120,1)', 32), x - s, y - s, s * 2, s * 2);
      ctx.restore();
    }
  }
}

/** A round-cut stone in a gold collar at (0, 0): radius r, in the current transform. */
function stone(ctx, r, color, deep, flash) {
  bead(ctx, 0, 0, r * 1.42);
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.05, 0, 0, r);
  g.addColorStop(0, '#FFE4E6');
  g.addColorStop(0.3, color);
  g.addColorStop(1, deep);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(0.7, r * 0.16);
  ctx.strokeStyle = '#2B0508';
  ctx.stroke();
  // Facets: a table and eight cuts round it.
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = Math.max(0.5, r * 0.08);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.39;
    const px = Math.cos(a) * r * 0.5;
    const py = Math.sin(a) * r * 0.5;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.39;
    ctx.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
    ctx.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96);
  }
  ctx.stroke();
  ctx.fillStyle = `rgba(255,255,255,${0.75 + 0.25 * flash})`;
  ctx.beginPath();
  ctx.ellipse(-r * 0.32, -r * 0.36, r * 0.24, r * 0.13, -0.6, 0, TAU);
  ctx.fill();
}

/** Where the two branches meet at the bottom: their crossed stems, and the card's gem over them. */
function knot(ctx, t, o) {
  const { c, k, R1, R2, color } = o;
  const x = c;
  const y = c + (R1 + R2) / 2 + 2 * k;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  // The stems, crossing: each a short tapering gold rod with a cut end.
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.rotate(s * 0.5);
    const g = ctx.createLinearGradient(0, -2.4, 0, 2.4);
    g.addColorStop(0, '#FEF3C7');
    g.addColorStop(0.45, '#F59E0B');
    g.addColorStop(1, '#78350F');
    ctx.beginPath();
    ctx.moveTo(-s * 12, -2.2);
    ctx.lineTo(s * 25, -1.3);
    ctx.lineTo(s * 26.5, 1.2);
    ctx.lineTo(-s * 12, 2.2);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#3B1503';
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  // The gem's glow, then the gem.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.5 + 0.2 * wave(t, 2);
  const s = 20 * k;
  ctx.drawImage(sprite('rgba(255,96,96,1)', 64), x - s, y - s, s * 2, s * 2);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  stone(ctx, 6.2, color, '#450A0A', Math.max(0, wave(t, 2, 0.2)));
  ctx.restore();
}

/** How far the crown's foot sits below the ring's outer edge: it is mounted over the polished band. */
const CROWN_Y = 8;
const CROWN_W = 1.18;

/** The crown on top of the ring: five points tipped with gold beads, a jewelled band, velvet inside. */
function crown(ctx, t, o) {
  const { c, k, R2 } = o;
  const x = c;
  const y = c - R2 + CROWN_Y * k;
  // Its light.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.55 + 0.15 * wave(t, 2);
  ctx.drawImage(sprite('rgba(255,200,90,1)', 64), x - 62 * k, y - 62 * k, 124 * k, 96 * k);
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k * CROWN_W, k);
  ctx.lineJoin = 'round';
  // Velvet inside the crown, seen between its points.
  const velvet = ctx.createLinearGradient(0, -32, 0, -4);
  velvet.addColorStop(0, '#9F1239');
  velvet.addColorStop(0.5, '#6B0F1F');
  velvet.addColorStop(1, '#2B0508');
  ctx.beginPath();
  ctx.moveTo(-31, -4);
  ctx.bezierCurveTo(-32, -22, -16, -31, 0, -31);
  ctx.bezierCurveTo(16, -31, 32, -22, 31, -4);
  ctx.closePath();
  ctx.fillStyle = velvet;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#2B0508';
  ctx.stroke();
  // The gold: five points over the band's back.
  const tips = [[-41, -24], [-21.5, -34], [0, -42], [21.5, -34], [41, -24]];
  const dips = [[-30, -9.5], [-11, -12], [11, -12], [30, -9.5]];
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(-34, 2);
    ctx.lineTo(tips[0][0], tips[0][1]);
    for (let i = 0; i < 4; i++) {
      const T = tips[i];
      const V = dips[i];
      const N = tips[i + 1];
      ctx.quadraticCurveTo(lerp(T[0], V[0], 0.35), lerp(T[1], V[1], 0.8), V[0], V[1]);
      ctx.quadraticCurveTo(lerp(V[0], N[0], 0.65), lerp(V[1], N[1], 0.2), N[0], N[1]);
    }
    ctx.lineTo(34, 2);
    ctx.quadraticCurveTo(0, -1.5, -34, 2);
    ctx.closePath();
  };
  const gold = ctx.createLinearGradient(0, -42, 0, 4);
  gold.addColorStop(0, '#FEF3C7');
  gold.addColorStop(0.28, '#FCD34D');
  gold.addColorStop(0.6, '#F59E0B');
  gold.addColorStop(1, '#B45309');
  body();
  ctx.fillStyle = gold;
  ctx.fill();
  // Lit from the left, shaded on the right; each point has a ridge down it.
  ctx.save();
  body();
  ctx.clip();
  const side = ctx.createLinearGradient(-41, 0, 41, 0);
  side.addColorStop(0, 'rgba(255,251,235,0.5)');
  side.addColorStop(0.4, 'rgba(255,251,235,0)');
  side.addColorStop(1, 'rgba(92,40,6,0.5)');
  ctx.fillStyle = side;
  ctx.fillRect(-45, -45, 90, 50);
  for (const [i, T] of tips.entries()) {
    const bx = T[0] * 0.8;
    // The shaded flank of the point.
    ctx.beginPath();
    ctx.moveTo(T[0], T[1]);
    ctx.lineTo(bx, -6);
    ctx.lineTo(bx + 11, -6);
    ctx.closePath();
    ctx.fillStyle = 'rgba(146,64,14,0.38)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(T[0], T[1] + 2);
    ctx.lineTo(bx, -7);
    ctx.strokeStyle = 'rgba(255,251,235,0.85)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    // A small pale stone set in each point.
    const sx = lerp(T[0], bx, 0.55);
    const sy = lerp(T[1], -7, 0.55);
    const tw = Math.pow(Math.max(0, wave(t, 2, i * 0.17)), 5);
    ctx.beginPath();
    ctx.moveTo(sx, sy - 3.2);
    ctx.lineTo(sx + 2.1, sy);
    ctx.lineTo(sx, sy + 3.2);
    ctx.lineTo(sx - 2.1, sy);
    ctx.closePath();
    ctx.fillStyle = `rgb(${lerp(255, 255, tw) | 0},${lerp(237, 255, tw) | 0},${lerp(180, 255, tw) | 0})`;
    ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = '#5F2B07';
    ctx.stroke();
  }
  // The sheen crosses the crown as it passes the top of the ring.
  const pass = sheenAt(t, -90, 3);
  if (pass > 0.02) {
    const sx = lerp(-60, 60, clamp01((((t + 0.5) % 1) - 0.42) / 0.2));
    const sg = ctx.createLinearGradient(sx - 14, 0, sx + 14, 0);
    sg.addColorStop(0, 'rgba(255,253,245,0)');
    sg.addColorStop(0.5, `rgba(255,253,245,${0.85 * pass})`);
    sg.addColorStop(1, 'rgba(255,253,245,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = sg;
    ctx.fillRect(-45, -45, 90, 50);
  }
  ctx.restore();
  body();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#3B1503';
  ctx.stroke();
  // The band: a heavier hoop across the foot of the crown, following the ring.
  const hoop = () => {
    ctx.beginPath();
    ctx.moveTo(-35.5, 5);
    ctx.lineTo(-34, -6.5);
    ctx.quadraticCurveTo(0, -11, 34, -6.5);
    ctx.lineTo(35.5, 5);
    ctx.quadraticCurveTo(0, 0.5, -35.5, 5);
    ctx.closePath();
  };
  const hg = ctx.createLinearGradient(0, -10, 0, 5);
  hg.addColorStop(0, '#B45309');
  hg.addColorStop(0.2, '#FDE68A');
  hg.addColorStop(0.45, '#F59E0B');
  hg.addColorStop(0.8, '#B45309');
  hg.addColorStop(1, '#78350F');
  hoop();
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#3B1503';
  ctx.stroke();
  // A bright line along its top and a row of beads along its bottom.
  ctx.beginPath();
  ctx.moveTo(-32.5, -5);
  ctx.quadraticCurveTo(0, -9.4, 32.5, -5);
  ctx.strokeStyle = 'rgba(255,251,235,0.85)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  for (let i = -6; i <= 6; i++) {
    const bx = i * 5.2;
    bead(ctx, bx, 3.4 - (1 - (bx * bx) / (34 * 34)) * 2.4, 1.25);
  }
  // Its jewels: a ruby in the middle, pale stones and small rubies to each side.
  const set = (sx, r, color, deep, ph) => {
    ctx.save();
    ctx.translate(sx, -3.6 + (sx * sx) / (34 * 34) * 2.2);
    stone(ctx, r, color, deep, Math.max(0, wave(t, 2, ph)));
    ctx.restore();
  };
  set(-25, 1.9, '#DC2626', '#450A0A', 0.6);
  set(25, 1.9, '#DC2626', '#450A0A', 0.1);
  set(-13, 2.2, '#FEF3C7', '#B45309', 0.35);
  set(13, 2.2, '#FEF3C7', '#B45309', 0.85);
  set(0, 3.4, '#DC2626', '#450A0A', 0);
  // A gold bead on each point, the largest on the middle one.
  for (const [i, T] of tips.entries()) bead(ctx, T[0], T[1] - 1, i === 2 ? 3.6 : 3);
  ctx.restore();
}

/** A four-pointed sparkle. */
function star(ctx, x, y, r, alpha, rot = 0) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(sprite('rgba(255,224,150,1)', 32), x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = '#FFFDF5';
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.fill();
  ctx.restore();
}

/** Sparkles: on the leaf tips as the sheen passes, on the crown, and a scatter twinkling on its own. */
function sparkles(ctx, t, o) {
  const { c, k, R2 } = o;
  for (const side of [1, -1]) {
    for (const f of wreathLeaves(t, o, side)) {
      if (f.row !== 0) continue;
      const [bx, by] = polar(c, c, R2 + f.base * k, f.a * DEG);
      const x = bx + Math.cos(f.dir * DEG) * f.len * k * 0.94;
      const y = by + Math.sin(f.dir * DEG) * f.len * k * 0.94;
      star(ctx, x, y, 7 * k, sheenAt(t, f.a, 16) * 1.1);
    }
  }
  // The crown's own: the middle bead, and two of the points, in turn.
  const top = c - R2 + CROWN_Y * k;
  star(ctx, c, top - 43 * k, (8 + 2 * wave(t, 2)) * k, 0.55 + 0.35 * wave(t, 2, 0.1));
  star(ctx, c - 21.5 * CROWN_W * k, top - 35 * k, 6 * k, Math.pow(Math.max(0, wave(t, 2, 0.4)), 4) * 0.9);
  star(ctx, c + 21.5 * CROWN_W * k, top - 35 * k, 6 * k, Math.pow(Math.max(0, wave(t, 2, 0.9)), 4) * 0.9);
  const rnd = seeded(64);
  for (let i = 0; i < 24; i++) {
    const a = rnd() * TAU;
    const r = o.R1 + (4 + rnd() * 42) * k;
    const [x, y] = polar(c, c, r, a);
    const tw = Math.pow(Math.max(0, wave(t, 1 + Math.floor(rnd() * 3), rnd())), 6);
    star(ctx, x, y, (3 + rnd() * 3.5) * k, tw * 0.9, rnd() * 0.5);
  }
}

/** Gold dust drifting up past the ring, glittering as it turns. */
function dust(ctx, t, o) {
  const rnd = seeded(8);
  const pale = sprite('rgba(255,247,214,1)', 32);
  const gold = sprite('rgba(252,191,73,1)', 32);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 90; i++) {
    const a = TAU * rnd();
    const r0 = o.R1 + (4 + rnd() * 46) * o.k;
    const phase = rnd();
    const age = lifeAt(t, 1 + Math.floor(rnd() * 2), phase);
    const [x0, y0] = polar(o.c, o.c, r0, a);
    const rise = (16 + rnd() * 26) * o.k;
    const x = x0 + Math.sin(TAU * (age * 1.5 + phase)) * 5 * o.k;
    const y = y0 + rise * 0.5 - rise * age;
    const s = (rnd() < 0.2 ? 1.2 + rnd() * 0.9 : 0.45 + rnd() * 0.65) * o.k;
    ctx.globalAlpha = Math.sin(Math.PI * age) * (0.55 + 0.45 * Math.sin(TAU * (age * 5 + phase)));
    ctx.drawImage(rnd() < 0.45 ? pale : gold, x - s * 3, y - s * 3, s * 6, s * 6);
  }
  ctx.restore();
}
})();
