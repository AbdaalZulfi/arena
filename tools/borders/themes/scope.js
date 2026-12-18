// Scope: a marksman's sight. A machined gunmetal bezel with engraved ticks and a knurled edge, a crimson
// hairline round the lens, four crosshair posts at the compass points, a reticle ring turning slowly
// outside it, and a red laser dot that sweeps the bezel once per loop, lighting each tick it passes.
// At the top, the marksman's medal: a tracer round over a crimson disc, steel wings either side.
// Gunmetal greys and crimson only: no gold.

(() => {
const DEG = Math.PI / 180;
const CRIMSON = '#E11D48';
const INK = '#05070A';

registerTheme({
  id: 'scope',
  name: 'Scope',
  seconds: 4,
  fps: 24,
  draw(ctx, t, opts = {}) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    // Designed on a 512 canvas (the face's radius 188, the margin 68); everything scales with the canvas.
    const k = S / 512;
    const R2 = R1 + 17 * k;
    const o = { c, k, R1, R2, Rm: R1 + (R2 - R1) * 0.36, Rr: R2 + 12 * k };

    sweep(ctx, t, o);
    backGlow(ctx, t, o);
    fineRing(ctx, t, o);
    reticle(ctx, t, o);
    posts(ctx, t, o);
    ring(ctx, t, o);
    notches(ctx, t, o);
    screws(ctx, t, o);
    gem(ctx, t, { ...o, color: opts.gem ?? CRIMSON });
    emblem(ctx, t, o);
    laser(ctx, t, o);
    glint(ctx, t, o);
    clearFace(ctx, c, c, R1, 0.5);
    fadeToEdge(ctx, 0.94);
  },
  /** Behind initials when there's no photo: the view down the scope. Dark glass, a reticle, a sweep. */
  inner(ctx, t) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    const k = S / 512;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R1, 0, TAU);
    ctx.clip();
    const g = ctx.createRadialGradient(c - R1 * 0.2, c - R1 * 0.25, R1 * 0.1, c, c, R1 * 1.05);
    g.addColorStop(0, '#2A3442');
    g.addColorStop(0.5, '#161C27');
    g.addColorStop(1, '#040609');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);

    // The lens coating: a cool reflection high on the glass, a crimson one low.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const breathe = 0.5 + 0.5 * wave(t, 1);
    const hi = ctx.createRadialGradient(c - R1 * 0.2, c - R1 * 1.5, R1 * 1.0, c - R1 * 0.2, c - R1 * 1.5, R1 * 1.42);
    hi.addColorStop(0, 'rgba(160,190,230,0)');
    hi.addColorStop(0.5, `rgba(160,190,230,${0.13 + 0.05 * breathe})`);
    hi.addColorStop(1, 'rgba(160,190,230,0)');
    ctx.fillStyle = hi;
    ctx.fillRect(0, 0, S, S);
    const lo = ctx.createRadialGradient(c + R1 * 0.3, c + R1 * 1.6, R1 * 1.0, c + R1 * 0.3, c + R1 * 1.6, R1 * 1.4);
    lo.addColorStop(0, 'rgba(225,29,72,0)');
    lo.addColorStop(0.5, `rgba(225,29,72,${0.13 - 0.04 * breathe})`);
    lo.addColorStop(1, 'rgba(225,29,72,0)');
    ctx.fillStyle = lo;
    ctx.fillRect(0, 0, S, S);
    // The sweep, in step with the laser on the bezel.
    const A = laserAngle(t);
    const sw = ctx.createConicGradient(A - 1.1, c, c);
    sw.addColorStop(0, 'rgba(225,29,72,0)');
    sw.addColorStop(1.1 / TAU, 'rgba(225,29,72,0.2)');
    sw.addColorStop(1.1 / TAU + 0.002, 'rgba(225,29,72,0)');
    sw.addColorStop(1, 'rgba(225,29,72,0)');
    ctx.fillStyle = sw;
    ctx.fillRect(0, 0, S, S);
    ctx.restore();

    // The reticle: range rings, hairlines that stop short of the middle (the initials sit there), mil dots.
    const sway = 1.5 * k;
    const rx = c + sway * wave(t, 1);
    const ry = c + sway * wave(t, 2, 0.25);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(209,213,219,0.5)';
    ctx.lineWidth = 1 * k;
    for (const [r, a] of [[0.9, 0.3], [0.7, 0.5]]) {
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(rx, ry, R1 * r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let q = 0; q < 4; q++) {
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate((q * TAU) / 4);
      // A thick post at the rim, a hairline inward.
      ctx.fillStyle = 'rgba(8,10,14,0.9)';
      ctx.fillRect(R1 * 0.82, -3 * k, R1 * 0.3, 6 * k);
      ctx.strokeStyle = 'rgba(229,231,235,0.7)';
      ctx.lineWidth = 1.1 * k;
      ctx.beginPath();
      ctx.moveTo(R1 * 0.52, 0);
      ctx.lineTo(R1 * 0.82, 0);
      ctx.stroke();
      for (let d = 0; d < 4; d++) {
        const x = R1 * (0.56 + d * 0.075);
        ctx.fillStyle = d === 2 ? CRIMSON : 'rgba(229,231,235,0.85)';
        ctx.beginPath();
        ctx.arc(x, 0, (d === 2 ? 2.4 : 1.7) * k, 0, TAU);
        ctx.fill();
      }
      // Ticks on the range ring between the hairlines.
      ctx.strokeStyle = 'rgba(209,213,219,0.45)';
      ctx.lineWidth = 1 * k;
      for (let i = 1; i < 9; i++) {
        ctx.rotate(TAU / 36);
        ctx.beginPath();
        ctx.moveTo(R1 * 0.7, 0);
        ctx.lineTo(R1 * (i % 3 === 0 ? 0.755 : 0.73), 0);
        ctx.stroke();
      }
      ctx.restore();
    }
    // A glint on the glass.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5 + 0.2 * wave(t, 1, 0.3);
    const gl = sprite('rgba(200,220,255,1)', 64);
    ctx.drawImage(gl, c - R1 * 0.78, c - R1 * 0.82, R1 * 0.34, R1 * 0.2);
    ctx.restore();
  },
});

/** Where the laser dot is: once round per loop, clockwise, starting just past the medal. */
const laserAngle = (t) => TAU * (t + 0.07) - Math.PI / 2;

const circle = (ctx, c, r, style, w) => {
  ctx.beginPath();
  ctx.arc(c, c, r, 0, TAU);
  ctx.strokeStyle = style;
  ctx.lineWidth = w;
  ctx.stroke();
};

function backGlow(ctx, t, { c, R1 }) {
  const S = ctx.canvas.width;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pulse = 0.85 + 0.15 * wave(t, 1);
  const g = ctx.createRadialGradient(c, c, R1, c, c, c);
  g.addColorStop(0, 'rgba(148,163,184,0)');
  g.addColorStop(0.2, `rgba(148,163,184,${0.3 * pulse})`);
  g.addColorStop(0.44, `rgba(225,29,72,${0.3 * pulse})`);
  g.addColorStop(0.8, 'rgba(159,18,57,0.05)');
  g.addColorStop(1, 'rgba(17,24,39,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();
}

/** The laser's light trailing behind it in the air between the bezel and the reticle ring. */
function sweep(ctx, t, { c, k, R2, Rr }) {
  const A = laserAngle(t);
  const span = 1.15;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createConicGradient(A - span, c, c);
  g.addColorStop(0, 'rgba(225,29,72,0)');
  g.addColorStop((span / TAU) * 0.7, 'rgba(225,29,72,0.16)');
  g.addColorStop(span / TAU, 'rgba(255,90,120,0.5)');
  g.addColorStop(span / TAU + 0.003, 'rgba(225,29,72,0)');
  g.addColorStop(1, 'rgba(225,29,72,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c * 2, c * 2);
  // Only between the bezel and a little past the reticle ring, fading outward.
  ctx.globalCompositeOperation = 'destination-in';
  const m = ctx.createRadialGradient(c, c, R2, c, c, Rr + 14 * k);
  m.addColorStop(0, 'rgba(0,0,0,1)');
  m.addColorStop(0.45, 'rgba(0,0,0,0.7)');
  m.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = m;
  ctx.fillRect(0, 0, c * 2, c * 2);
  ctx.restore();
}

/** A fine ring of dashes close to the bezel, turning the other way (twelve-fold: a twelfth per loop). */
function fineRing(ctx, t, { c, k, R2 }) {
  const r = R2 + 5.6 * k;
  const rot = -(TAU / 12) * t;
  ctx.save();
  ctx.lineCap = 'butt';
  for (let i = 0; i < 72; i++) {
    const a = rot + (i / 72) * TAU;
    const long = i % 6 === 0;
    const half = (long ? 1.6 : 0.5) * DEG;
    ctx.beginPath();
    ctx.arc(c, c, r, a - half, a + half);
    ctx.strokeStyle = long ? 'rgba(243,244,246,0.85)' : 'rgba(156,163,175,0.7)';
    ctx.lineWidth = (long ? 2 : 1.5) * k;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The reticle ring outside the bezel: four machined steel segments, a range scale engraved in them and
 * standing off their outer side, crimson end stops, and a crimson pointer in each gap. Four-fold, so a
 * quarter turn per loop is seamless.
 */
function reticle(ctx, t, { c, k, Rr }) {
  const rot = (TAU / 4) * t + 45 * DEG;
  const half = 31 * DEG;
  const Ri = Rr - 3.4 * k;
  const Ro = Rr + 3.4 * k;
  const body = ctx.createRadialGradient(c, c, Ri, c, c, Ro);
  body.addColorStop(0, '#0B0F17');
  body.addColorStop(0.2, '#4B5563');
  body.addColorStop(0.5, '#9CA3AF');
  body.addColorStop(0.66, '#F3F4F6');
  body.addColorStop(0.8, '#6B7280');
  body.addColorStop(1, '#111827');
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  for (let q = 0; q < 4; q++) {
    const mid = rot + (q * TAU) / 4 + 45 * DEG;
    // The scale standing off the segment: a tick every four degrees, long ones at the quarters.
    for (let i = -7; i <= 7; i++) {
      const a = mid + i * 4 * DEG;
      const len = (i === 0 ? 8 : i % 4 === 0 ? 5.5 : 3.2) * k;
      const [x0, y0] = polar(c, c, Ro + 1.6 * k, a);
      const [x1, y1] = polar(c, c, Ro + 1.6 * k + len, a);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.strokeStyle = i === 0 ? '#FB7185' : 'rgba(209,213,219,0.9)';
      ctx.lineWidth = (i === 0 ? 2 : 1.3) * k;
      ctx.stroke();
    }
    // The segment.
    const sector = (a, b, inset) => {
      ctx.beginPath();
      ctx.arc(c, c, b, mid - half + inset, mid + half - inset);
      ctx.arc(c, c, a, mid + half - inset, mid - half + inset, true);
      ctx.closePath();
    };
    sector(Ri, Ro, 0);
    ctx.fillStyle = body;
    ctx.fill();
    // Light across its length: brightest toward the upper left, like the bezel.
    ctx.save();
    ctx.clip();
    const lit = ctx.createConicGradient(-Math.PI * 0.75, c, c);
    lit.addColorStop(0, 'rgba(255,255,255,0.4)');
    lit.addColorStop(0.2, 'rgba(255,255,255,0)');
    lit.addColorStop(0.55, 'rgba(0,0,0,0.45)');
    lit.addColorStop(0.85, 'rgba(0,0,0,0)');
    lit.addColorStop(1, 'rgba(255,255,255,0.4)');
    ctx.fillStyle = lit;
    ctx.fillRect(0, 0, c * 2, c * 2);
    // Engraved marks across it.
    for (let i = -6; i <= 6; i++) {
      if (i === 0) continue;
      const a = mid + i * 4 * DEG;
      const [x0, y0] = polar(c, c, Ri + (i % 2 ? 2.6 : 0.8) * k, a);
      const [x1, y1] = polar(c, c, Ro, a);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.strokeStyle = 'rgba(5,7,10,0.8)';
      ctx.lineWidth = 1.1 * k;
      ctx.stroke();
    }
    ctx.restore();
    sector(Ri, Ro, 0);
    ctx.lineWidth = 1.3 * k;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c, c, Ro - 1.5 * k, mid - half + 0.012, mid + half - 0.012);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 0.9 * k;
    ctx.stroke();
    // A crimson window at its middle, lit.
    const [wx, wy] = polar(c, c, Rr, mid);
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(mid);
    ctx.fillStyle = INK;
    ctx.fillRect(-2.8 * k, -4.2 * k, 5.6 * k, 8.4 * k);
    ctx.fillStyle = '#FB7185';
    ctx.shadowColor = CRIMSON;
    ctx.shadowBlur = 5 * k;
    ctx.fillRect(-1.5 * k, -3 * k, 3 * k, 6 * k);
    ctx.restore();
    // Crimson end stops.
    for (const e of [-1, 1]) {
      const a = mid + e * half;
      const [x, y] = polar(c, c, Rr, a);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.fillStyle = INK;
      ctx.fillRect(-5.4 * k, -2.7 * k, 10.8 * k, 5.4 * k);
      const eg = ctx.createLinearGradient(0, -1.7 * k, 0, 1.7 * k);
      eg.addColorStop(0, '#FDA4AF');
      eg.addColorStop(0.4, CRIMSON);
      eg.addColorStop(1, '#881337');
      ctx.fillStyle = eg;
      ctx.fillRect(-4.3 * k, -1.6 * k, 8.6 * k, 3.2 * k);
      ctx.restore();
    }
    // The pointer in the gap, aimed at the bezel.
    const pa = rot + (q * TAU) / 4;
    const [px, py] = polar(c, c, Rr + 0.5 * k, pa);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(pa);
    ctx.beginPath();
    ctx.moveTo(-5.6 * k, 0);
    ctx.lineTo(4.4 * k, -5.6 * k);
    ctx.lineTo(4.4 * k, 5.6 * k);
    ctx.closePath();
    const pg = ctx.createLinearGradient(0, -4 * k, 0, 4 * k);
    pg.addColorStop(0, '#FDA4AF');
    pg.addColorStop(0.45, CRIMSON);
    pg.addColorStop(1, '#881337');
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.lineWidth = 1.1 * k;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // All four pulse together: the ring turns a quarter per loop, so each takes the next one's place.
    ctx.globalAlpha = 0.5 + 0.25 * wave(t, 2);
    ctx.drawImage(sprite('rgba(225,29,72,1)', 32), px - 10 * k, py - 10 * k, 20 * k, 20 * k);
    ctx.restore();
  }
  ctx.restore();
}

/** Steel across a part's width: dark edges, a bright line off-centre. */
function steelAcross(ctx, half) {
  const g = ctx.createLinearGradient(0, -half, 0, half);
  g.addColorStop(0, '#111827');
  g.addColorStop(0.22, '#6B7280');
  g.addColorStop(0.4, '#F3F4F6');
  g.addColorStop(0.58, '#9CA3AF');
  g.addColorStop(0.85, '#374151');
  g.addColorStop(1, '#0B0F17');
  return g;
}

/** The crosshair posts at the compass points, reaching out from the bezel (the top one is the medal). */
function posts(ctx, t, { c, k, R2 }) {
  for (const q of [0, 1, 2]) {
    const a = [0, 90, 180][q] * DEG;
    const from = q === 1 ? 9 : 1.5; // the bottom post starts under the gem's setting
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(a);
    ctx.translate(R2 + from * k, 0);
    ctx.scale(k, k);
    const len = 29 - from;
    // The collar it stands on.
    ctx.beginPath();
    ctx.rect(-1, -8, 6.5, 16);
    ctx.fillStyle = steelAcross(ctx, 8);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // The post: tapering to a blunt point.
    ctx.beginPath();
    ctx.moveTo(4.5, -5.4);
    ctx.lineTo(len * 0.5, -4.6);
    ctx.lineTo(len - 2, -1.6);
    ctx.lineTo(len, 0);
    ctx.lineTo(len - 2, 1.6);
    ctx.lineTo(len * 0.5, 4.6);
    ctx.lineTo(4.5, 5.4);
    ctx.closePath();
    ctx.fillStyle = steelAcross(ctx, 5.4);
    ctx.fill();
    ctx.stroke();
    // A crimson inlay down its length, lit.
    const pulse = 0.5 + 0.5 * wave(t, 2, q / 4 + 0.07);
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(len - 6, 0);
    ctx.strokeStyle = '#4C0519';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = `rgb(${lerp(225, 255, pulse) | 0},${lerp(29, 110, pulse) | 0},${lerp(72, 130, pulse) | 0})`;
    ctx.lineWidth = 1.8;
    ctx.shadowColor = CRIMSON;
    ctx.shadowBlur = (3.3 + 4 * pulse) * k;
    ctx.stroke();
    ctx.restore();
  }
}

/** The bezel: a knurled edge, a machined face with engraved ticks, a glossy chamfer down to the lens. */
function ring(ctx, t, o) {
  const { c, k, R1, R2, Rm } = o;
  const band = (a, b) => {
    ctx.beginPath();
    ctx.arc(c, c, b, 0, TAU);
    ctx.arc(c, c, a, 0, TAU, true);
    ctx.closePath();
  };
  const metal = (a, b, stops) => {
    const g = ctx.createRadialGradient(c, c, a, c, c, b);
    stops.forEach(([at, col]) => g.addColorStop(at, col));
    band(a, b);
    ctx.fillStyle = g;
    ctx.fill();
  };
  // Machined steel catches the light in spokes: bright and dark lobes round the bezel.
  const spokes = (alphaLight, alphaDark, turn = 0) => {
    const g = ctx.createConicGradient(-Math.PI * 0.78 + turn, c, c);
    const n = 6;
    for (let i = 0; i <= n; i++) {
      g.addColorStop(i / n, `rgba(255,255,255,${alphaLight})`);
      if (i < n) {
        g.addColorStop((i + 0.2) / n, 'rgba(255,255,255,0)');
        g.addColorStop((i + 0.5) / n, `rgba(0,0,0,${alphaDark})`);
        g.addColorStop((i + 0.8) / n, 'rgba(0,0,0,0)');
      }
    }
    return g;
  };

  // The knurled edge: teeth round the outside.
  const Rk = R2 + 1.3 * k;
  circle(ctx, c, Rk, INK, 4.6 * k);
  ctx.save();
  const pitch = (TAU * Rk) / 132;
  ctx.setLineDash([pitch * 0.56, pitch * 0.44]);
  circle(ctx, c, Rk, '#6B7280', 3 * k);
  circle(ctx, c, Rk, spokes(0.55, 0.55), 3 * k);
  ctx.restore();

  // The face and the chamfer.
  metal(Rm, R2, [[0, '#040507'], [0.1, '#151B26'], [0.34, '#2B3442'], [0.56, '#465160'], [0.64, '#C3C9D2'], [0.71, '#4B5563'], [0.88, '#1A212C'], [1, '#050608']]);
  metal(R1, Rm, [[0, '#020304'], [0.35, '#111827'], [0.7, '#2A3340'], [1, '#05070A']]);
  ctx.save();
  band(Rm, R2);
  ctx.clip();
  ctx.fillStyle = spokes(0.3, 0.45);
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  // A sheen travels round opposite the laser.
  const sheen = ctx.createConicGradient(laserAngle(t) + Math.PI, c, c);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.03, 'rgba(255,255,255,0.75)');
  sheen.addColorStop(0.07, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = sheen;
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  ctx.restore();

  // Bevels and outlines.
  circle(ctx, c, R2 - 1.5 * k, 'rgba(255,255,255,0.5)', 1.1 * k);
  circle(ctx, c, R2 - 0.2 * k, 'rgba(0,0,0,0.7)', 1.2 * k);
  circle(ctx, c, R1 + 1.3 * k, 'rgba(203,213,225,0.3)', 1 * k);
  circle(ctx, c, R1 - 0.4 * k, 'rgba(0,0,0,0.9)', 1.6 * k);

  // The crimson hairline round the lens.
  circle(ctx, c, Rm, INK, 3.4 * k);
  const red = ctx.createConicGradient(-Math.PI * 0.75, c, c);
  red.addColorStop(0, '#FDA4AF');
  red.addColorStop(0.12, CRIMSON);
  red.addColorStop(0.5, '#9F1239');
  red.addColorStop(0.88, CRIMSON);
  red.addColorStop(1, '#FDA4AF');
  circle(ctx, c, Rm, red, 1.7 * k);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.shadowColor = CRIMSON;
  ctx.shadowBlur = 5 * k;
  circle(ctx, c, Rm, `rgba(225,29,72,${0.35 + 0.2 * wave(t, 2)})`, 1.2 * k);
  ctx.restore();

  // Engraved ticks: sixty round the face, every fifth long. Each lights as the laser passes and cools.
  const n = 60;
  const glow = sprite('rgba(255,60,95,1)', 32);
  const A0 = (laserAngle(t) + Math.PI / 2) / TAU;
  ctx.lineCap = 'butt';
  for (let i = 0; i < n; i++) {
    if (i % 15 === 0) continue; // the notches are there
    const a = (i / n) * TAU - Math.PI / 2;
    const since = lifeAt(A0, 1, -i / n);
    const hit = Math.max(Math.exp(-since * 11), Math.exp(-(1 - since) * 70));
    const major = i % 5 === 0;
    const r0 = Rm + (major ? 2.6 : 5.2) * k;
    const r1 = R2 - 2.2 * k;
    const w = (major ? 2.6 : 1.6) * k;
    const off = 0.9 * k;
    const line = (shift, style) => {
      const [x0, y0] = polar(c, c, r0, a);
      const [x1, y1] = polar(c, c, r1, a);
      const dx = -Math.sin(a) * shift;
      const dy = Math.cos(a) * shift;
      ctx.beginPath();
      ctx.moveTo(x0 + dx, y0 + dy);
      ctx.lineTo(x1 + dx, y1 + dy);
      ctx.strokeStyle = style;
      ctx.lineWidth = w;
      ctx.stroke();
    };
    // Paint-filled, like a watch bezel: pale on the dark steel, a shadow on one side.
    line(-off, 'rgba(0,0,0,0.7)');
    line(0, `rgb(${lerp(229, 255, hit) | 0},${lerp(231, 70, hit) | 0},${lerp(235, 105, hit) | 0})`);
    if (hit > 0.05) {
      const [x, y] = polar(c, c, (r0 + r1) / 2, a);
      const s = (major ? 8 : 6) * k;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = hit * 0.85;
      ctx.drawImage(glow, x - s, y - s, s * 2, s * 2);
      ctx.restore();
    }
  }
}

/** A V cut into the bezel at each compass point, a crimson line in it. */
function notches(ctx, t, { c, k, R2, Rm }) {
  for (let q = 0; q < 4; q++) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate((q * TAU) / 4);
    ctx.beginPath();
    ctx.moveTo(R2 + 0.4 * k, -5 * k);
    ctx.lineTo(Rm + 2.6 * k, 0);
    ctx.lineTo(R2 + 0.4 * k, 5 * k);
    ctx.closePath();
    ctx.fillStyle = '#030406';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(R2 + 0.2 * k, 5 * k);
    ctx.lineTo(Rm + 2.6 * k, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1 * k;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(Rm + 4.5 * k, 0);
    ctx.lineTo(R2, 0);
    ctx.strokeStyle = '#FB7185';
    ctx.lineWidth = 1.3 * k;
    ctx.shadowColor = CRIMSON;
    ctx.shadowBlur = 4 * k;
    ctx.stroke();
    ctx.restore();
  }
}

/** Four slotted screws on the diagonals. */
function screws(ctx, t, { c, k, R2, Rm }) {
  const r = (Rm + R2) / 2 + 0.3 * k;
  for (let q = 0; q < 4; q++) {
    const [x, y] = polar(c, c, r, (45 + q * 90) * DEG);
    const s = 3.9 * k;
    const g = ctx.createRadialGradient(x - s * 0.4, y - s * 0.45, s * 0.1, x, y, s);
    g.addColorStop(0, '#F9FAFB');
    g.addColorStop(0.45, '#9CA3AF');
    g.addColorStop(1, '#1F2937');
    ctx.beginPath();
    ctx.arc(x, y, s, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.2 * k;
    ctx.strokeStyle = INK;
    ctx.stroke();
    const slot = (25 + q * 50) * DEG;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(slot) * s * 0.75, y - Math.sin(slot) * s * 0.75);
    ctx.lineTo(x + Math.cos(slot) * s * 0.75, y + Math.sin(slot) * s * 0.75);
    ctx.strokeStyle = 'rgba(5,7,10,0.9)';
    ctx.lineWidth = 1.2 * k;
    ctx.stroke();
  }
}

/** The laser dot on the bezel: a hot point, a streak behind it, a flare across it. */
function laser(ctx, t, { c, k, R2, Rm }) {
  const A = laserAngle(t);
  const r = (Rm + R2) / 2 + 0.5 * k;
  const [x, y] = polar(c, c, r, A);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // The streak it leaves on the steel.
  const span = 0.9;
  const g = ctx.createConicGradient(A - span, c, c);
  g.addColorStop(0, 'rgba(225,29,72,0)');
  g.addColorStop((span / TAU) * 0.6, 'rgba(225,29,72,0.35)');
  g.addColorStop(span / TAU, 'rgba(255,120,150,1)');
  g.addColorStop(span / TAU + 0.002, 'rgba(225,29,72,0)');
  g.addColorStop(1, 'rgba(225,29,72,0)');
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(c, c, r, A - span, A);
  ctx.strokeStyle = g;
  ctx.lineWidth = 2.6 * k;
  ctx.shadowColor = CRIMSON;
  ctx.shadowBlur = 6 * k;
  ctx.stroke();
  ctx.shadowBlur = 0;
  // The dot.
  const pulse = 0.92 + 0.08 * wave(t, 12);
  ctx.globalAlpha = 0.8;
  ctx.drawImage(sprite('rgba(225,29,72,1)', 64), x - 29 * k, y - 29 * k, 58 * k, 58 * k);
  ctx.globalAlpha = 1;
  ctx.drawImage(sprite('rgba(255,70,105,1)', 64), x - 11 * k * pulse, y - 11 * k * pulse, 22 * k * pulse, 22 * k * pulse);
  ctx.drawImage(sprite('rgba(255,228,230,1)', 32), x - 5.5 * k, y - 5.5 * k, 11 * k, 11 * k);
  // The flare: a thin bright line across the dot, the way a lens draws a point of light.
  const fl = 30 * k * pulse;
  const fg = ctx.createLinearGradient(x - fl, 0, x + fl, 0);
  fg.addColorStop(0, 'rgba(255,90,120,0)');
  fg.addColorStop(0.5, 'rgba(255,200,210,0.95)');
  fg.addColorStop(1, 'rgba(255,90,120,0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.ellipse(x, y, fl, 1.1 * k, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y, 1 * k, fl * 0.42, 0, 0, TAU);
  const vg = ctx.createLinearGradient(0, y - fl * 0.42, 0, y + fl * 0.42);
  vg.addColorStop(0, 'rgba(255,90,120,0)');
  vg.addColorStop(0.5, 'rgba(255,200,210,0.9)');
  vg.addColorStop(1, 'rgba(255,90,120,0)');
  ctx.fillStyle = vg;
  ctx.fill();
  ctx.restore();
}

/** The lens glints: a soft reflection lying in the chamfer, and a star that flashes once per loop. */
function glint(ctx, t, { c, k, R1, R2, Rm }) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  // Reflections in the glossy chamfer: a long cool one upper left, a short one lower right.
  const r = (R1 + Rm) / 2;
  const arcGlint = (from, to, color, w) => {
    const g = ctx.createConicGradient(from * DEG, c, c);
    const span = (to - from) / 360;
    g.addColorStop(0, color.replace('A', '0'));
    g.addColorStop(span * 0.5, color.replace('A', '0.85'));
    g.addColorStop(span, color.replace('A', '0'));
    g.addColorStop(1, color.replace('A', '0'));
    ctx.beginPath();
    ctx.arc(c, c, r, from * DEG, to * DEG);
    ctx.strokeStyle = g;
    ctx.lineWidth = w;
    ctx.stroke();
  };
  arcGlint(196, 262, 'rgba(226,236,255,A)', 2.2 * k);
  arcGlint(28, 62, 'rgba(160,190,255,A)', 1.6 * k);
  arcGlint(100, 128, 'rgba(255,120,150,A)', 1.4 * k);
  // The star, on the bezel's upper left shoulder.
  const flash = Math.pow(Math.max(0, Math.cos(TAU * (t - 0.62))), 10);
  const idle = 0.28 + 0.1 * wave(t, 3);
  const power = Math.max(flash, idle);
  const a = 226 * DEG;
  const [x, y] = polar(c, c, R2 - 3.5 * k, a);
  ctx.translate(x, y);
  ctx.rotate(a + Math.PI / 2);
  ctx.globalAlpha = Math.min(1, power * 1.2);
  const s = 20 * k * (0.5 + 0.5 * power);
  ctx.drawImage(sprite('rgba(210,228,255,1)', 64), -s * 0.6, -s * 0.6, s * 1.2, s * 1.2);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  // Long along the bezel, short across it (the face is just inside).
  const pts = [[s, 0], [1.3 * k, 1.3 * k], [0, s * 0.42], [-1.3 * k, 1.3 * k], [-s, 0], [-1.3 * k, -1.3 * k], [0, -s * 0.42], [1.3 * k, -1.3 * k]];
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** A wing blade of the medal: root at the origin, pointing along +x. */
function blade(ctx, len, w) {
  ctx.beginPath();
  ctx.moveTo(0, -w / 2);
  ctx.lineTo(len * 0.86, -w / 2);
  ctx.lineTo(len, -w * 0.05);
  ctx.lineTo(len * 0.74, w / 2);
  ctx.lineTo(0, w / 2);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -w / 2, 0, w / 2);
  g.addColorStop(0, '#F3F4F6');
  g.addColorStop(0.3, '#9CA3AF');
  g.addColorStop(0.62, '#4B5563');
  g.addColorStop(1, '#111827');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(2, -w / 2 + 1.3);
  ctx.lineTo(len * 0.85, -w / 2 + 1.3);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

/**
 * The marksman's medal at the top: steel wings either side of a crimson enamel disc, and a tracer round
 * standing on it, point up.
 */
function emblem(ctx, t, { c, k, R1, R2 }) {
  const ox = c;
  const oy = c - (R1 + R2) / 2;
  ctx.save();
  ctx.translate(ox, oy + 1.5 * k);
  ctx.scale(k * 1.2, k * 1.2);
  // Wings: four blades a side, the lowest lying along the bezel.
  const fan = [
    { x: 9, y: -20, a: 36, len: 22, w: 6.4 },
    { x: 10, y: -17, a: 21, len: 31, w: 7 },
    { x: 10, y: -13, a: 7, len: 40, w: 7.4 },
    { x: 9, y: -8.6, a: -6, len: 47, w: 7.4 },
  ];
  for (const side of [-1, 1]) {
    for (const f of fan) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.translate(f.x, f.y);
      ctx.rotate(-f.a * DEG);
      blade(ctx, f.len, f.w);
      ctx.restore();
    }
  }
  // The disc: a steel rim, crimson enamel.
  const cy = -5;
  const rim = ctx.createLinearGradient(-13, cy - 13, 13, cy + 13);
  rim.addColorStop(0, '#F9FAFB');
  rim.addColorStop(0.35, '#9CA3AF');
  rim.addColorStop(0.65, '#374151');
  rim.addColorStop(1, '#111827');
  ctx.beginPath();
  ctx.arc(0, cy, 13.5, 0, TAU);
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  const en = ctx.createRadialGradient(-3, cy - 4, 1, 0, cy, 10.5);
  en.addColorStop(0, '#FB7185');
  en.addColorStop(0.45, CRIMSON);
  en.addColorStop(1, '#6B0F2A');
  ctx.beginPath();
  ctx.arc(0, cy, 10, 0, TAU);
  ctx.fillStyle = en;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.stroke();
  // A crosshair engraved in the enamel.
  ctx.strokeStyle = 'rgba(40,4,14,0.65)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(0, cy, 6.6, 0, TAU);
  ctx.moveTo(-10, cy);
  ctx.lineTo(10, cy);
  ctx.stroke();

  // The round: a steel case, a crimson band, a bright point.
  ctx.scale(1.22, 1.04);
  const steel = ctx.createLinearGradient(-5, 0, 5, 0);
  steel.addColorStop(0, '#111827');
  steel.addColorStop(0.22, '#6B7280');
  steel.addColorStop(0.4, '#F9FAFB');
  steel.addColorStop(0.6, '#9CA3AF');
  steel.addColorStop(0.85, '#374151');
  steel.addColorStop(1, '#0B0F17');
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  // Case, with its rim.
  ctx.beginPath();
  ctx.moveTo(-5.4, 6);
  ctx.lineTo(5.4, 6);
  ctx.lineTo(5.4, 3.6);
  ctx.lineTo(4.6, 2.8);
  ctx.lineTo(4.6, -12);
  ctx.lineTo(3.7, -14.5);
  ctx.lineTo(-3.7, -14.5);
  ctx.lineTo(-4.6, -12);
  ctx.lineTo(-4.6, 2.8);
  ctx.lineTo(-5.4, 3.6);
  ctx.closePath();
  ctx.fillStyle = steel;
  ctx.fill();
  ctx.stroke();
  // The bullet.
  const lead = ctx.createLinearGradient(-4, 0, 4, 0);
  lead.addColorStop(0, '#374151');
  lead.addColorStop(0.3, '#D1D5DB');
  lead.addColorStop(0.45, '#FFFFFF');
  lead.addColorStop(0.7, '#9CA3AF');
  lead.addColorStop(1, '#1F2937');
  ctx.beginPath();
  ctx.moveTo(-3.7, -14.5);
  ctx.bezierCurveTo(-3.9, -23, -2.2, -29, 0, -33.5);
  ctx.bezierCurveTo(2.2, -29, 3.9, -23, 3.7, -14.5);
  ctx.closePath();
  ctx.fillStyle = lead;
  ctx.fill();
  ctx.stroke();
  // The tracer's crimson point.
  ctx.save();
  ctx.clip();
  const tip = ctx.createLinearGradient(-4, 0, 4, 0);
  tip.addColorStop(0, '#6B0F2A');
  tip.addColorStop(0.4, '#FB7185');
  tip.addColorStop(1, '#9F1239');
  ctx.fillStyle = tip;
  ctx.fillRect(-5, -34, 10, 8.5);
  ctx.restore();
  ctx.stroke();
  // Crimson band and a groove on the case.
  ctx.fillStyle = CRIMSON;
  ctx.fillRect(-4.6, -11.4, 9.2, 2.4);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillRect(-2.6, -11.4, 1.6, 2.4);
  ctx.strokeStyle = 'rgba(5,7,10,0.7)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-4.6, -11.4);
  ctx.lineTo(4.6, -11.4);
  ctx.moveTo(-4.6, -9);
  ctx.lineTo(4.6, -9);
  ctx.moveTo(-4.6, 1.2);
  ctx.lineTo(4.6, 1.2);
  ctx.stroke();
  // The point glows: it is a tracer.
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.6 + 0.3 * wave(t, 2);
  ctx.drawImage(sprite('rgba(255,70,105,1)', 32), -9, -39, 18, 18);
  ctx.restore();
}

/** The card's gem, set in a steel plate at the bottom of the bezel. */
function gem(ctx, t, o) {
  const { c, k, R1, R2, color } = o;
  const x = c;
  const y = c + (R1 + R2) / 2;
  const s = 5.6 * k;
  ctx.save();
  ctx.translate(x, y);
  // The plate: a hexagon of steel.
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    ctx.lineTo(Math.cos(a) * s * 2.1, Math.sin(a) * s * 1.9);
  }
  ctx.closePath();
  const sg = ctx.createLinearGradient(-s * 2, -s * 2, s * 2, s * 2);
  sg.addColorStop(0, '#F3F4F6');
  sg.addColorStop(0.3, '#9CA3AF');
  sg.addColorStop(0.62, '#374151');
  sg.addColorStop(1, '#0B0F17');
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.lineWidth = 1.3 * k;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    ctx.lineTo(Math.cos(a) * s * 1.6, Math.sin(a) * s * 1.45);
  }
  ctx.closePath();
  ctx.fillStyle = '#0B0F17';
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.5 + 0.25 * wave(t, 2);
  ctx.drawImage(sprite('rgba(225,29,72,1)', 64), x - s * 2.6, y - s * 2.6, s * 5.2, s * 5.2);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.85, 0);
  ctx.lineTo(0, s * 1.05);
  ctx.lineTo(-s * 0.85, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(-s, -s, s, s);
  g.addColorStop(0, '#FFE4E6');
  g.addColorStop(0.35, color);
  g.addColorStop(1, '#4C0519');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.2 * k;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(0, s * 1.05);
  ctx.moveTo(-s * 0.85, 0);
  ctx.lineTo(s * 0.85, 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 0.8 * k;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.25, -s * 0.35, s * 0.18, s * 0.1, -0.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}
})();
