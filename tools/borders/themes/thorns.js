// Thorns: a crown of blood thorns. A blackened crimson ring wound with briar: two canes coil round the
// ring itself (over it in front, behind it at the back) and a third runs outside, all of them bristling
// with thorns that point outward. Dark roses sit on it (the largest at the top, over a fan of long
// thorns), a red glint runs along the briar once per loop, blood gathers and drips from the lower
// thorns, and a crimson mist hangs round it.
// Every colour here is a red of one hue (rose-crimson): a second title wears this border hue-shifted.

(() => {
registerTheme({
  id: 'thorns',
  name: 'Thorns',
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

    mist(ctx, t, o);
    crownThorns(ctx, t, o);
    canes(ctx, o, false);
    thorns(ctx, t, o, 0);
    ring(ctx, t, o);
    canes(ctx, o, true);
    thorns(ctx, t, o, 1);
    glint(ctx, t, o);
    gem(ctx, t, { ...o, color: opts.gem ?? '#E11D48' });
    roses(ctx, t, o);
    drips(ctx, t, o);
    motes(ctx, t, { ...o, seed: 5, count: 34 });
    clearFace(ctx, c, c, R1, 0.5);
    fadeToEdge(ctx, 0.94);
  },
  /** Behind initials when there's no photo: a dark blood-red dusk, mist turning, petals falling. */
  inner(ctx, t) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    const k = S / 512;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R1, 0, TAU);
    ctx.clip();
    const g = ctx.createRadialGradient(c, c + R1 * 0.9, R1 * 0.1, c, c + R1 * 0.2, R1 * 1.3);
    g.addColorStop(0, '#7F1230');
    g.addColorStop(0.42, '#3A0814');
    g.addColorStop(1, '#100306');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // Mist: slow puffs drifting across.
    const rnd = seeded(83);
    const puff = sprite('rgba(225,29,72,1)', 64);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) {
      const age = lifeAt(t, 1, rnd());
      const x = c + (rnd() * 2 - 1) * R1 * 0.8 + (age - 0.5) * R1 * 0.3 * (rnd() < 0.5 ? -1 : 1);
      const y = c + (rnd() * 1.4 - 0.4) * R1;
      const s = (0.35 + rnd() * 0.4) * R1;
      ctx.globalAlpha = Math.sin(Math.PI * age) * 0.16;
      ctx.drawImage(puff, x - s, y - s * 0.7, s * 2, s * 1.4);
    }
    // Petals falling, turning as they go.
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 16; i++) {
      const age = lifeAt(t, 1, rnd());
      const x0 = c + (rnd() * 2 - 1) * R1 * 0.85;
      const sway = Math.sin(TAU * (age * (1 + Math.floor(rnd() * 2)) + rnd())) * 12 * k;
      const y = c - R1 * 1.05 + age * R1 * 2.1;
      const s = (5 + rnd() * 5) * k;
      const spin = TAU * (rnd() + age * (rnd() < 0.5 ? 1 : -1));
      const far = rnd();
      ctx.save();
      ctx.translate(x0 + sway, y);
      ctx.rotate(spin);
      ctx.scale(1, 0.55 + 0.4 * Math.sin(TAU * (age * 2 + far)));
      ctx.globalAlpha = 0.45 + 0.4 * far;
      const pg = ctx.createLinearGradient(-s, -s, s, s);
      pg.addColorStop(0, '#F43F6B');
      pg.addColorStop(0.5, '#BE123C');
      pg.addColorStop(1, '#4C0519');
      ctx.beginPath();
      ctx.moveTo(0, s);
      ctx.bezierCurveTo(-s * 1.1, s * 0.3, -s * 0.8, -s, 0, -s * 0.8);
      ctx.bezierCurveTo(s * 0.8, -s, s * 1.1, s * 0.3, 0, s);
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // Dark toward the rim, and a little in the middle for the initials.
    const v = ctx.createRadialGradient(c, c, R1 * 0.5, c, c, R1);
    v.addColorStop(0, 'rgba(12,2,4,0.25)');
    v.addColorStop(0.5, 'rgba(12,2,4,0.05)');
    v.addColorStop(1, 'rgba(12,2,4,0.75)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, S, S);
    ctx.restore();
  },
});

const DEG = Math.PI / 180;
const STEPS = 720;

/** The three canes, as radii round the ring (in 512-canvas pixels from the ring's outer edge R2). */
const WINDS = 11;
const helix = (th, phase) => ({ r: -3.5 + 13.5 * Math.cos(WINDS * th + phase), front: Math.sin(WINDS * th + phase) });
const outer = (th) => 8.5 + 4.2 * Math.sin(7 * th + 1) + 2 * Math.sin(13 * th + 2.2);

function mist(ctx, t, { S, c, k, R1, R2 }) {
  const pulse = 0.85 + 0.15 * wave(t, 1);
  const g = ctx.createRadialGradient(c, c, R1, c, c, c);
  g.addColorStop(0, 'rgba(225,29,72,0)');
  g.addColorStop(0.2, `rgba(200,20,60,${0.42 * pulse})`);
  g.addColorStop(0.62, `rgba(127,20,40,${0.2 * pulse})`);
  g.addColorStop(1, 'rgba(90,10,30,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  // Puffs drifting slowly round, each coming and going once per loop.
  const rnd = seeded(17);
  const puff = sprite('rgba(225,29,72,1)', 64);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 34; i++) {
    const age = lifeAt(t, 1, rnd());
    const a = rnd() * TAU + (age - 0.5) * 0.5 * (rnd() < 0.5 ? -1 : 1);
    const [x, y] = polar(c, c, R2 + (4 + rnd() * 20) * k, a);
    const s = (16 + rnd() * 16) * k;
    ctx.globalAlpha = Math.sin(Math.PI * age) * 0.2;
    ctx.drawImage(puff, x - s, y - s, s * 2, s * 2);
  }
  ctx.restore();
}

/** Strokes a path like a round cane: a dark outline, the bark, a lit ridge along its upper left. */
function cane(ctx, pts, w, k) {
  if (pts.length < 2) return;
  const trace = (dx, dy) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0] + dx, pts[0][1] + dy);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] + dx, pts[i][1] + dy);
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  trace(0, 0);
  ctx.strokeStyle = '#0E0204';
  ctx.lineWidth = w + 2.4 * k;
  ctx.stroke();
  ctx.strokeStyle = '#33060D';
  ctx.lineWidth = w;
  ctx.stroke();
  trace(-w * 0.1, -w * 0.1);
  ctx.strokeStyle = '#64101E';
  ctx.lineWidth = w * 0.58;
  ctx.stroke();
  trace(-w * 0.2, -w * 0.2);
  ctx.strokeStyle = 'rgba(214,40,80,0.8)';
  ctx.lineWidth = w * 0.2;
  ctx.stroke();
}

/** The canes: behind the ring (front false: the outer cane and the coils' far halves) or over it. */
function canes(ctx, o, front) {
  const { c, k, R2 } = o;
  ctx.save();
  if (!front) {
    const pts = [];
    for (let i = 0; i <= STEPS; i++) {
      const th = (i / STEPS) * TAU;
      pts.push(polar(c, c, R2 + outer(th) * k, th));
    }
    cane(ctx, pts, 5.6 * k, k);
  }
  for (const [phase, w] of [[Math.PI, 4.4], [0, 6.2]]) {
    let run = [];
    for (let i = 0; i <= STEPS; i++) {
      const th = (i / STEPS) * TAU;
      const h = helix(th, phase);
      // A little overlap where a coil passes round the ring's edge, so the halves join.
      const mine = front ? h.front > -0.1 : h.front < 0.1;
      if (mine) run.push(polar(c, c, R2 + h.r * k, th));
      if ((!mine || i === STEPS) && run.length) {
        cane(ctx, run, w * k, k);
        run = [];
      }
    }
  }
  ctx.restore();
}

/**
 * A thorn: its root at the origin (2w wide), along +x, hooked toward +y by hook (a share of its
 * length). Near-black at the root through blood red to a pale tip.
 */
function thorn(ctx, len, w, hook, lw = 1, glow = 0) {
  const ty = hook * len;
  const g = ctx.createLinearGradient(0, 0, len, ty);
  g.addColorStop(0, '#2A0509');
  g.addColorStop(0.28, '#7A0F22');
  g.addColorStop(0.58, '#E11D48');
  g.addColorStop(0.84, '#FB7393');
  g.addColorStop(1, '#FFE4E8');
  // The root flares into the cane.
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -w * 1.5);
  ctx.quadraticCurveTo(len * 0.1, -w * 0.95, len * 0.24, -w * 0.62 + ty * 0.05);
  ctx.quadraticCurveTo(len * 0.62, -w * 0.3 + ty * 0.42, len, ty);
  ctx.quadraticCurveTo(len * 0.56, w * 0.36 + ty * 0.52, len * 0.24, w * 0.62 + ty * 0.1);
  ctx.quadraticCurveTo(len * 0.1, w * 0.95, -w * 0.5, w * 1.5);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = '#100204';
  ctx.stroke();
  // A lit edge and a shaded one.
  ctx.beginPath();
  ctx.moveTo(len * 0.12, -w * 0.7);
  ctx.quadraticCurveTo(len * 0.55, -w * 0.3 + ty * 0.36, len * 0.96, ty * 0.96);
  ctx.strokeStyle = `rgba(254,205,211,${0.5 + 0.5 * glow})`;
  ctx.lineWidth = Math.max(0.7 * lw, w * 0.16);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(len * 0.12, w * 0.6);
  ctx.quadraticCurveTo(len * 0.5, w * 0.3 + ty * 0.5, len * 0.9, ty * 0.92);
  ctx.strokeStyle = 'rgba(28,5,5,0.45)';
  ctx.lineWidth = Math.max(0.7 * lw, w * 0.2);
  ctx.stroke();
}

/** How strongly the glint lights something at angle th: it runs round clockwise from the top. */
const struck = (t, th, sharp = 0.2) => {
  let d = (th + Math.PI / 2) / TAU - t;
  d -= Math.round(d);
  const x = (d * TAU) / sharp;
  return Math.exp(-x * x);
};

/** The thorns, all sizes, leaning every way but always outward. Layer 0 sits behind the ring's coils. */
const THORNS = (() => {
  const rnd = seeded(31);
  const list = [];
  const N = 124;
  for (let i = 0; i < N; i++) {
    const th = ((i + rnd() * 0.85) / N) * TAU;
    const big = rnd();
    const coil = rnd() < 0.36;
    list.push({
      th,
      len: lerp(9, 31, Math.pow(big, 1.5)),
      lean: (rnd() * 2 - 1) * 42 * DEG,
      hook: (rnd() * 2 - 1) * 0.32,
      wide: 0.24 + rnd() * 0.1,
      layer: rnd() < 0.45 ? 0 : 1,
      coil,
      jp: rnd(),
    });
  }
  // Small over large, so the big thorns stand behind the little ones.
  return list.sort((a, b) => b.len - a.len);
})();

function thorns(ctx, t, o, layer) {
  const { c, k, R2 } = o;
  for (const f of THORNS) {
    if (f.layer !== layer) continue;
    // Rooted on the outer cane, or on a coil where it swings outside the ring.
    let r = outer(f.th);
    if (f.coil) {
      const h = helix(f.th, 0);
      if (h.r > 3) r = h.r;
    }
    const lean = f.lean;
    const room = (39.5 - r) / Math.cos(lean);
    // Taller toward the top (a crown), shorter underneath.
    const len = Math.min(f.len * lerp(0.72, 1.12, (1 - Math.sin(f.th)) / 2), room) * k;
    const [x, y] = polar(c, c, R2 + r * k, f.th);
    const hit = struck(t, f.th);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(f.th + lean);
    thorn(ctx, len, Math.max(2.2 * k, len * f.wide), f.hook, k, hit);
    ctx.restore();
    if (hit > 0.04) {
      const tipA = f.th + lean;
      const tx = x + Math.cos(tipA) * len * 0.92;
      const ty = y + Math.sin(tipA) * len * 0.92;
      const s = (5 * k + len * 0.22) * hit;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = hit;
      ctx.drawImage(sprite('rgba(255,150,172,1)', 32), tx - s, ty - s, s * 2, s * 2);
      ctx.restore();
    }
  }
}

/** The crown: long thorns fanned up behind the top rose. */
function crownThorns(ctx, t, o) {
  const { c, k, R1 } = o;
  const fan = [
    { a: -78, len: 30, hook: -0.24 },
    { a: 78, len: 30, hook: 0.24 },
    { a: -58, len: 32, hook: -0.2 },
    { a: 58, len: 32, hook: 0.2 },
    { a: -36, len: 34, hook: -0.14 },
    { a: 36, len: 34, hook: 0.14 },
    { a: -15, len: 36, hook: -0.08 },
    { a: 15, len: 36, hook: 0.08 },
    { a: 0, len: 37, hook: 0 },
  ];
  const x = c;
  const y = c - R1 - 19 * k;
  const breath = wave(t, 1, 0.15);
  for (const f of fan) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((-90 + f.a * (1 + 0.03 * breath)) * DEG);
    thorn(ctx, f.len * k, f.len * 0.2 * k, f.hook, k, struck(t, -Math.PI / 2, 0.3));
    ctx.restore();
  }
}

/** The glint: a red light running along the briar once per loop, a star at its head. */
function glint(ctx, t, o) {
  const { c, k, R2 } = o;
  const head = -Math.PI / 2 + TAU * t;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'butt';
  // Its tail along the outer cane and the coil.
  const tail = 1.1;
  const n = 44;
  for (const path of [outer, (th) => helix(th, 0).r]) {
    for (let i = 0; i < n; i++) {
      const a0 = head - (tail * (i + 1)) / n;
      const a1 = head - (tail * i) / n;
      if (path !== outer && (helix(a0, 0).front < 0 || helix(a1, 0).front < 0) && helix(a0, 0).r < 1) continue;
      const fade = Math.pow(1 - i / n, 2.2);
      const [x0, y0] = polar(c, c, R2 + path(a0) * k, a0);
      const [x1, y1] = polar(c, c, R2 + path(a1) * k, a1);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.strokeStyle = `rgba(255,120,150,${0.85 * fade})`;
      ctx.lineWidth = (1.2 + 2 * fade) * k;
      ctx.stroke();
    }
  }
  const [hx, hy] = polar(c, c, R2 + outer(head) * k, head);
  const flick = 0.85 + 0.15 * wave(t, 6);
  let s = 15 * k * flick;
  ctx.globalAlpha = 0.9;
  ctx.drawImage(sprite('rgba(255,90,125,1)', 64), hx - s, hy - s, s * 2, s * 2);
  s = 5 * k;
  ctx.drawImage(sprite('rgba(255,228,233,1)', 32), hx - s, hy - s, s * 2, s * 2);
  // A four-pointed star.
  ctx.translate(hx, hy);
  ctx.rotate(TAU * t);
  for (let i = 0; i < 4; i++) {
    const len = (i % 2 ? 7 : 12) * k * flick;
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, 'rgba(255,228,233,0.95)');
    g.addColorStop(1, 'rgba(255,120,150,0)');
    ctx.beginPath();
    ctx.moveTo(0, -1.1 * k);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, 1.1 * k);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.rotate(Math.PI / 2);
  }
  ctx.restore();
}

/** A leaf: stem at the origin, along +x, toothed, a pale midrib. */
function leaf(ctx, len, w, lw = 1) {
  const g = ctx.createLinearGradient(0, -w, len * 0.4, w);
  g.addColorStop(0, '#9F1239');
  g.addColorStop(0.5, '#5A0A18');
  g.addColorStop(1, '#22040A');
  ctx.beginPath();
  ctx.moveTo(0, 0);
  const teeth = 5;
  for (let i = 1; i <= teeth; i++) {
    const s = i / teeth;
    const y = -w * Math.sin(Math.PI * Math.pow(s, 0.8)) * 0.95;
    ctx.lineTo(len * (s - 0.07), y * 1.02 - w * 0.12);
    ctx.lineTo(len * s, y);
  }
  for (let i = teeth - 1; i >= 0; i--) {
    const s = i / teeth;
    const y = w * Math.sin(Math.PI * Math.pow(s, 0.8)) * 0.95;
    ctx.lineTo(len * (s + 0.13), y * 1.02 + w * 0.12);
    ctx.lineTo(len * s, y);
  }
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = '#100204';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(len * 0.04, 0);
  ctx.lineTo(len * 0.94, 0);
  for (let i = 1; i < teeth; i++) {
    const x = (len * i) / teeth;
    ctx.moveTo(x, 0);
    ctx.lineTo(x + len * 0.1, -w * 0.5);
    ctx.moveTo(x, 0);
    ctx.lineTo(x + len * 0.1, w * 0.5);
  }
  ctx.strokeStyle = 'rgba(254,205,211,0.38)';
  ctx.lineWidth = 0.7 * lw;
  ctx.stroke();
}

/** A dark rose seen from above, radius r: rings of petals, each lit along its lip, a tight heart. */
function rose(ctx, r, open, lw = 1) {
  const rings = [
    { n: 5, off: 0.5, size: 0.6, rot: 0, lip: '#C81E45' },
    { n: 5, off: 0.33, size: 0.5, rot: 36, lip: '#E11D48' },
    { n: 4, off: 0.19, size: 0.38, rot: 12, lip: '#F0406A' },
    { n: 3, off: 0.08, size: 0.27, rot: 50, lip: '#F87495' },
  ];
  // A shadow under it.
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.drawImage(sprite('rgba(10,1,3,1)', 64), -r * 1.35, -r * 1.25, r * 2.7, r * 2.7);
  ctx.restore();
  for (const [ri, ring] of rings.entries()) {
    for (let i = 0; i < ring.n; i++) {
      const w = ring.size * r * 0.98;
      const h = ring.size * r;
      ctx.save();
      ctx.rotate((ring.rot + (i * 360) / ring.n) * DEG + open * 0.05 * (ri % 2 ? 1 : -1));
      ctx.translate(0, -ring.off * r * (1 + 0.04 * open));
      const g = ctx.createRadialGradient(0, h * 0.4, h * 0.1, 0, h * 0.1, h * 1.15);
      g.addColorStop(0, '#0E0103');
      g.addColorStop(0.4, '#3A0710');
      g.addColorStop(0.74, '#851230');
      g.addColorStop(0.93, '#C81E45');
      g.addColorStop(1, ring.lip);
      ctx.beginPath();
      ctx.moveTo(0, h * 0.4);
      ctx.bezierCurveTo(-w * 1.2, h * 0.25, -w * 1.0, -h * 0.9, 0, -h * 0.78);
      ctx.bezierCurveTo(w * 1.0, -h * 0.9, w * 1.2, h * 0.25, 0, h * 0.4);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 0.9 * lw;
      ctx.strokeStyle = 'rgba(16,2,4,0.9)';
      ctx.stroke();
      // The lip catches the light.
      ctx.beginPath();
      ctx.moveTo(-w * 0.72, -h * 0.5);
      ctx.bezierCurveTo(-w * 0.45, -h * 0.82, w * 0.45, -h * 0.82, w * 0.72, -h * 0.5);
      ctx.strokeStyle = `rgba(254,205,211,${0.26 + ri * 0.09})`;
      ctx.lineWidth = 0.8 * lw;
      ctx.stroke();
      ctx.restore();
    }
  }
  // Light on its upper left, shade on its lower right: it's a round thing, not a badge.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.02, 0, TAU);
  ctx.clip();
  ctx.globalAlpha = 0.5;
  ctx.drawImage(sprite('rgba(10,1,3,1)', 64), -r * 0.4, -r * 0.3, r * 1.9, r * 1.9);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.3;
  ctx.drawImage(sprite('rgba(255,110,145,1)', 64), -r * 1.25, -r * 1.3, r * 1.7, r * 1.7);
  ctx.restore();
  // The heart: a tight spiral.
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.12, 0, TAU);
  ctx.fillStyle = '#2A0409';
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * TAU * 1.4;
    const rr = r * 0.13 * (i / 20);
    if (i === 0) ctx.moveTo(0, 0);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.strokeStyle = 'rgba(254,205,211,0.6)';
  ctx.lineWidth = 0.8 * lw;
  ctx.stroke();
}

/** The roses: the largest at the top over the crown of thorns, smaller ones lower down, leaves beside them. */
const ROSES = [
  { at: 270, r: 20.5, out: 21.5, turn: 0, leaves: [[-160, 24], [-20, 24]] },
  { at: 150, r: 14.5, out: 16.5, turn: 20, leaves: [[70, 20], [-128, 18]] },
  { at: 30, r: 14.5, out: 16.5, turn: -20, leaves: [[110, 20], [-52, 18]] },
  { at: 213, r: 11, out: 15.5, turn: 40, leaves: [[150, 15]] },
  { at: 327, r: 11, out: 15.5, turn: -40, leaves: [[30, 15]] },
];
function roses(ctx, t, o) {
  const { c, k, R1 } = o;
  for (const [i, f] of ROSES.entries()) {
    const [x, y] = polar(c, c, R1 + f.out * k, f.at * DEG);
    const open = wave(t, 1, i * 0.21);
    ctx.save();
    ctx.translate(x, y);
    for (const [a, len] of f.leaves) {
      ctx.save();
      ctx.rotate(a * DEG + 0.04 * open);
      ctx.translate(f.r * 0.55 * k, 0);
      leaf(ctx, len * k, len * 0.3 * k, k);
      ctx.restore();
    }
    ctx.rotate(f.turn * DEG);
    rose(ctx, f.r * k, open, k);
    // A red light in its heart, in time with the glint passing.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.08 + 0.5 * struck(t, f.at * DEG, 0.35);
    const s = f.r * 1.1 * k;
    ctx.drawImage(sprite('rgba(244,63,107,1)', 64), -s, -s, s * 2, s * 2);
    ctx.restore();
  }
}

/** A drop of blood, s wide, hanging from the origin: stretch pulls it long. */
function drop(ctx, s, stretch = 1, lw = 1) {
  const h = s * 2.1 * stretch;
  const g = ctx.createRadialGradient(-s * 0.3, h - s * 1.15, s * 0.1, 0, h - s * 0.9, s * 1.5);
  g.addColorStop(0, '#FECDD3');
  g.addColorStop(0.22, '#F0305C');
  g.addColorStop(0.62, '#B0123A');
  g.addColorStop(1, '#4C0519');
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(s * 0.25, h * 0.4, s, h * 0.55, s, h - s);
  ctx.arc(0, h - s, s, 0, Math.PI);
  ctx.bezierCurveTo(-s, h * 0.55, -s * 0.25, h * 0.4, 0, 0);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 0.8 * lw;
  ctx.strokeStyle = 'rgba(28,5,5,0.85)';
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,240,243,0.85)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.35, h - s * 1.25, s * 0.22, s * 0.34, 0.5, 0, TAU);
  ctx.fill();
}

/** Blood gathering on the lower thorns and falling: each drop swells, lets go, and is gone. */
const DRIPS = (() => {
  const rnd = seeded(53);
  return [24, 49, 68, 84, 97, 113, 131, 157, 196, 344].map((at) => ({
    th: (at + (rnd() - 0.5) * 6) * DEG,
    phase: rnd(),
    lives: rnd() < 0.5 ? 1 : 2,
    size: 3 + rnd() * 1.6,
    fall: 20 + rnd() * 10,
  }));
})();
function drips(ctx, t, o) {
  const { c, k, R2 } = o;
  for (const d of DRIPS) {
    const age = lifeAt(t, d.lives, d.phase);
    const [x, y0] = polar(c, c, R2 + (outer(d.th) + 2) * k, d.th);
    const hang = 0.5;
    let y = y0;
    let s = d.size * k;
    let stretch = 1;
    let alpha = 1;
    if (age < hang) {
      const grow = smooth(age / hang);
      s *= 0.25 + 0.75 * grow;
      stretch = 0.8 + 0.5 * grow;
      alpha = Math.min(1, age * 12);
    } else {
      const f = (age - hang) / (1 - hang);
      y += d.fall * k * f * f;
      stretch = 1.3 + 0.3 * f;
      alpha = 1 - Math.pow(f, 3);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    drop(ctx, s, stretch, k);
    ctx.restore();
  }
}

/** Fine red motes sinking through the mist. */
function motes(ctx, t, o) {
  const rnd = seeded(o.seed);
  const spark = sprite('rgba(255,170,188,1)', 32);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < o.count; i++) {
    const a = TAU * rnd();
    const r0 = o.R1 + (8 + rnd() * 36) * o.k;
    const phase = rnd();
    const age = lifeAt(t, 1 + Math.floor(rnd() * 2), phase);
    const [x0, y0] = polar(o.c, o.c, r0, a);
    const x = x0 + Math.sin(TAU * (age + phase)) * 4 * o.k;
    const y = y0 + (8 + rnd() * 14) * o.k * age;
    const s = (0.8 + rnd() * 1.1) * o.k;
    ctx.globalAlpha = Math.sin(Math.PI * age) * (0.55 + 0.45 * Math.sin(TAU * (age * 5 + phase)));
    ctx.drawImage(spark, x - s * 3, y - s * 3, s * 6, s * 6);
  }
  ctx.restore();
}

/** The ring: blackened crimson metal in two bands, a sheen travelling round, thorn marks etched in it. */
function ring(ctx, t, o) {
  const { c, k, R1, R2 } = o;
  const band = (a, b) => {
    ctx.beginPath();
    ctx.arc(c, c, b, 0, TAU);
    ctx.arc(c, c, a, 0, TAU, true);
    ctx.closePath();
  };
  const Rm = R1 + (R2 - R1) * 0.3;
  const metal = (a, b, stops) => {
    const g = ctx.createRadialGradient(c, c, a, c, c, b);
    stops.forEach(([at, col]) => g.addColorStop(at, col));
    band(a, b);
    ctx.fillStyle = g;
    ctx.fill();
  };
  metal(Rm, R2, [[0, '#070102'], [0.2, '#1C0407'], [0.46, '#450A12'], [0.58, '#7F1D1D'], [0.64, '#C22A48'], [0.7, '#5C0E18'], [0.88, '#1C0505'], [1, '#060101']]);
  metal(R1, Rm, [[0, '#080102'], [0.5, '#3A0710'], [1, '#120204']]);
  ctx.save();
  band(R1, R2);
  ctx.clip();
  const lit = ctx.createConicGradient(-Math.PI * 0.75, c, c);
  lit.addColorStop(0, 'rgba(254,205,211,0.16)');
  lit.addColorStop(0.22, 'rgba(254,205,211,0)');
  lit.addColorStop(0.5, 'rgba(0,0,0,0.42)');
  lit.addColorStop(0.78, 'rgba(0,0,0,0)');
  lit.addColorStop(1, 'rgba(254,205,211,0.16)');
  ctx.fillStyle = lit;
  ctx.fillRect(c - R2, c - R2, R2 * 2, R2 * 2);
  // The sheen travels with the glint.
  const sheen = ctx.createConicGradient(TAU * t - Math.PI / 2 - TAU * 0.035, c, c);
  sheen.addColorStop(0, 'rgba(255,220,228,0)');
  sheen.addColorStop(0.03, 'rgba(255,200,212,0.6)');
  sheen.addColorStop(0.07, 'rgba(255,220,228,0)');
  sheen.addColorStop(1, 'rgba(255,220,228,0)');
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
  arc(R2 - 1.6 * k, 'rgba(254,205,211,0.32)', 1.1 * k);
  arc(Rm + 1.2 * k, 'rgba(244,63,107,0.4)', 1.1 * k);
  arc(Rm, 'rgba(0,0,0,0.8)', 1.4 * k);
  arc(R1 + 1.5 * k, `rgba(244,63,107,${0.5 + 0.2 * wave(t, 2)})`, 1.1 * k);
  arc(R2 + 0.8 * k, 'rgba(0,0,0,0.85)', 1.8 * k);
  arc(R1 - 0.4 * k, 'rgba(0,0,0,0.85)', 1.6 * k);
  // Thorn marks cut into the outer band, lit as the glint goes by.
  const mid = (Rm + R2) / 2;
  const n = 56;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU - Math.PI / 2;
    const hit = struck(t, a, 0.3);
    const [x, y] = polar(c, c, mid, a);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + Math.PI / 2 + (i % 2 ? 0.5 : -0.5));
    ctx.beginPath();
    ctx.moveTo(0, -3.6 * k);
    ctx.quadraticCurveTo(1.7 * k, 0.4 * k, 0, 3.2 * k);
    ctx.quadraticCurveTo(-1.2 * k, 0.4 * k, 0, -3.6 * k);
    ctx.fillStyle = `rgba(${lerp(26, 255, hit) | 0},${lerp(4, 170, hit) | 0},${lerp(7, 190, hit) | 0},${0.7 + 0.3 * hit})`;
    ctx.fill();
    ctx.restore();
  }
}

/** The card's gem: a drop-cut ruby set in the bottom of the ring. */
function gem(ctx, t, o) {
  const { c, k, R1, R2, color } = o;
  const x = c;
  const y = c + (R1 + R2) / 2 - 1 * k;
  const s = 5.4 * k;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.55 + 0.25 * wave(t, 2);
  ctx.drawImage(sprite('rgba(244,63,107,1)', 64), x - s * 2.6, y - s * 2.4, s * 5.2, s * 5.2);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  const shape = (m) => {
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.35 * m);
    ctx.bezierCurveTo(s * 0.5 * m, -s * 0.5 * m, s * 0.95 * m, 0, s * 0.95 * m, s * 0.5 * m);
    ctx.arc(0, s * 0.5 * m, s * 0.95 * m, 0, Math.PI);
    ctx.bezierCurveTo(-s * 0.95 * m, 0, -s * 0.5 * m, -s * 0.5 * m, 0, -s * 1.35 * m);
    ctx.closePath();
  };
  shape(1.32);
  const sg = ctx.createLinearGradient(-s, -s, s, s);
  sg.addColorStop(0, '#C2314F');
  sg.addColorStop(0.5, '#4A0912');
  sg.addColorStop(1, '#0E0203');
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.lineWidth = 1.2 * k;
  ctx.strokeStyle = '#080102';
  ctx.stroke();
  shape(1);
  const g = ctx.createLinearGradient(-s, -s, s, s * 1.3);
  g.addColorStop(0, '#FFE4E6');
  g.addColorStop(0.36, color);
  g.addColorStop(1, '#4C0519');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1 * k;
  ctx.strokeStyle = '#1A0207';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.35);
  ctx.lineTo(0, s * 1.45);
  ctx.moveTo(-s * 0.95, s * 0.5);
  ctx.lineTo(0, -s * 0.2);
  ctx.lineTo(s * 0.95, s * 0.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 0.8 * k;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.32, s * 0.1, s * 0.16, s * 0.3, 0.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}
})();
