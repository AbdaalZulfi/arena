// Fortune: the wheel that starts every match. The ring is a prize wheel: amethyst and onyx enamel
// segments between silver dividers, a peg on every divider, turning slowly under a fixed flapper at the
// top that ticks as each peg passes. Scalloped lace with marquee bulbs round the rim, chase lights racing
// the other way, a pair of dice at the bottom, four-point stars glinting. Amethyst and silver, no gold.

(() => {
const DEG = Math.PI / 180;
/** Enamel segments (and pegs) round the wheel. */
const N = 24;
/** Segments the wheel turns per loop: a whole number of amethyst/onyx pairs, so the loop is seamless. */
const STEPS = 4;
/** Where the pegs sit at t = 0 (the still at 0.13 catches the flapper mid-tick). */
const U0 = 0.51;
const frac = (x) => x - Math.floor(x);

registerTheme({
  id: 'fortune',
  name: 'Fortune',
  seconds: 4,
  fps: 24,
  draw(ctx, t, opts = {}) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    // Designed on a 512 canvas (the face's radius 188, the margin 68); everything scales with the canvas.
    const k = S / 512;
    const R2 = R1 + 17 * k;
    const o = { c, k, R1, R2, u: STEPS * t + U0, step: TAU / N };

    backGlow(ctx, t, o);
    petals(ctx, t, o);
    wheel(ctx, t, o);
    pegs(ctx, t, o);
    comets(ctx, t, o);
    gem(ctx, t, { ...o, color: opts.gem ?? '#A855F7' });
    dice(ctx, t, o);
    pointer(ctx, t, o);
    glints(ctx, t, o);
    dust(ctx, t, o);
    clearFace(ctx, c, c, R1, 0.5);
    fadeToEdge(ctx, 0.94);
  },
  /** Behind initials when there's no photo: the wheel's face, turning in the dark, stars at its rim. */
  inner(ctx, t) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    const k = S / 512;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R1, 0, TAU);
    ctx.clip();
    const g = ctx.createRadialGradient(c, c, 0, c, c, R1);
    g.addColorStop(0, '#0C0718');
    g.addColorStop(0.55, '#160B30');
    g.addColorStop(1, '#2C1368');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // The wheel's wedges, one pair of them per loop.
    const n = 12;
    const rot = ((2 * t) / n) * TAU - Math.PI / 2;
    const wedge = ctx.createRadialGradient(c, c, R1 * 0.3, c, c, R1);
    wedge.addColorStop(0, 'rgba(168,85,247,0)');
    wedge.addColorStop(0.7, 'rgba(150,80,240,0.16)');
    wedge.addColorStop(1, 'rgba(190,130,255,0.42)');
    ctx.fillStyle = wedge;
    for (let i = 0; i < n; i += 2) {
      const a = rot + (i / n) * TAU;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, R1, a, a + TAU / n);
      ctx.closePath();
      ctx.fill();
    }
    const spoke = ctx.createRadialGradient(c, c, R1 * 0.35, c, c, R1);
    spoke.addColorStop(0, 'rgba(229,231,235,0)');
    spoke.addColorStop(1, 'rgba(229,231,235,0.5)');
    ctx.strokeStyle = spoke;
    ctx.lineWidth = 1.2 * k;
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * TAU;
      ctx.beginPath();
      ctx.moveTo(...polar(c, c, R1 * 0.35, a));
      ctx.lineTo(...polar(c, c, R1, a));
      ctx.stroke();
    }
    // Two rings engraved in the face.
    for (const [r, al] of [[0.9, 0.3], [0.62, 0.16]]) {
      ctx.beginPath();
      ctx.arc(c, c, R1 * r, 0, TAU);
      ctx.strokeStyle = `rgba(233,213,255,${al})`;
      ctx.lineWidth = 1 * k;
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    // A light sweeping round once per loop.
    const sweep = ctx.createConicGradient(TAU * t - Math.PI / 2, c, c);
    sweep.addColorStop(0, 'rgba(196,150,255,0)');
    sweep.addColorStop(0.8, 'rgba(196,150,255,0)');
    sweep.addColorStop(0.95, 'rgba(196,150,255,0.3)');
    sweep.addColorStop(0.985, 'rgba(196,150,255,0.06)');
    sweep.addColorStop(1, 'rgba(196,150,255,0)');
    ctx.fillStyle = sweep;
    ctx.fillRect(0, 0, S, S);
    // A breathing glow at the rim.
    const rim = ctx.createRadialGradient(c, c, R1 * 0.7, c, c, R1);
    rim.addColorStop(0, 'rgba(168,85,247,0)');
    rim.addColorStop(1, `rgba(168,85,247,${0.3 + 0.1 * wave(t, 2)})`);
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, S, S);
    // Stars glinting near the rim.
    const rnd = seeded(47);
    for (let i = 0; i < 16; i++) {
      const a = TAU * rnd();
      const r = R1 * lerp(0.6, 0.92, rnd());
      const age = lifeAt(t, 1 + Math.floor(rnd() * 2), rnd());
      const s = lerp(4, 10, rnd()) * k * Math.pow(Math.sin(Math.PI * age), 2);
      const [x, y] = polar(c, c, r, a);
      glint(ctx, x, y, s, 1);
    }
    ctx.globalCompositeOperation = 'source-over';
    // The middle stays dark for the initials.
    const dark = ctx.createRadialGradient(c, c, 0, c, c, R1 * 0.72);
    dark.addColorStop(0, 'rgba(8,4,18,0.8)');
    dark.addColorStop(0.6, 'rgba(8,4,18,0.5)');
    dark.addColorStop(1, 'rgba(8,4,18,0)');
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, S, S);
    ctx.restore();
  },
});

/** The chase lights: two heads racing anticlockwise, a full turn each per loop, tails behind them. */
const chase = (a, t) => Math.exp(-6 * frac((a / TAU) * 2 + 2 * t));

function backGlow(ctx, t, { c, R1 }) {
  const S = ctx.canvas.width;
  const pulse = 0.85 + 0.15 * wave(t, 2);
  const g = ctx.createRadialGradient(c, c, R1, c, c, c);
  g.addColorStop(0, 'rgba(168,85,247,0)');
  g.addColorStop(0.2, `rgba(150,72,240,${0.55 * pulse})`);
  g.addColorStop(0.55, `rgba(91,33,182,${0.28 * pulse})`);
  g.addColorStop(1, 'rgba(46,16,101,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
}

/** A four-point star with drawn-in sides. */
function star4(ctx, x, y, r, rot = 0, waist = 0.2) {
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = rot + (i * TAU) / 4;
    const m = a + TAU / 8;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    const b = a + TAU / 4;
    ctx.quadraticCurveTo(x + Math.cos(m) * r * waist, y + Math.sin(m) * r * waist, x + Math.cos(b) * r, y + Math.sin(b) * r);
  }
  ctx.closePath();
}

/** A glint: a white four-point star in a lilac halo (drawn with 'lighter' by the caller). */
function glint(ctx, x, y, s, alpha) {
  if (s <= 0.05) return;
  ctx.save();
  ctx.globalAlpha = alpha * 0.7;
  ctx.drawImage(sprite('rgba(190,140,255,1)', 64), x - s * 1.5, y - s * 1.5, s * 3, s * 3);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#FFFFFF';
  star4(ctx, x, y, s, 0, 0.14);
  ctx.fill();
  star4(ctx, x, y, s * 0.45, TAU / 8, 0.2);
  ctx.fill();
  ctx.restore();
}

/** A scalloped marquee round the rim: an enamel petal between each pair of pegs (it turns with the wheel). */
function petals(ctx, t, o) {
  const { c, k, R2, u, step } = o;
  const g = ctx.createRadialGradient(c, c, R2, c, c, R2 + 13 * k);
  g.addColorStop(0, '#07040E');
  g.addColorStop(0.3, '#1D0C4A');
  g.addColorStop(0.62, '#4C1D95');
  g.addColorStop(0.86, '#8A4DEB');
  g.addColorStop(1, '#C9A4FF');
  for (let i = 0; i < N; i++) {
    const a0 = -Math.PI / 2 + (i + u) * step;
    const am = a0 + step / 2;
    const shape = (inset) => {
      const [x0, y0] = polar(c, c, R2 - k, a0 + step * inset);
      const [x1, y1] = polar(c, c, R2 - k, a0 + step * (1 - inset));
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(
        ...polar(c, c, R2 + (17 - 26 * inset) * k, a0 + step * (0.1 + inset)),
        ...polar(c, c, R2 + (17 - 26 * inset) * k, a0 + step * (0.9 - inset)),
        x1, y1,
      );
      ctx.closePath();
    };
    shape(0);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.6 * k;
    ctx.strokeStyle = '#07040E';
    ctx.stroke();
    // A silver edge, lit from the top left.
    const lit = 0.5 + 0.5 * Math.cos(am + Math.PI * 0.75);
    const v = Math.round(lerp(120, 245, lit));
    ctx.lineWidth = 1.6 * k;
    ctx.strokeStyle = `rgb(${v},${v + 2},${Math.min(255, v + 12)})`;
    ctx.stroke();
    // An engraved inner line.
    shape(0.2);
    ctx.lineWidth = 0.8 * k;
    ctx.strokeStyle = 'rgba(233,213,255,0.4)';
    ctx.stroke();
  }
}

/** The wheel: an inner bezel, the enamel segments, an outer rail; light across it and a travelling sheen. */
function wheel(ctx, t, o) {
  const { c, k, R1, R2, u, step } = o;
  const Ra = R1 + 3.6 * k;
  const Rb = R1 + 14.4 * k;
  const Rc = R2 + 2 * k;
  const band = (a, b) => {
    ctx.beginPath();
    ctx.arc(c, c, b, 0, TAU);
    ctx.arc(c, c, a, 0, TAU, true);
    ctx.closePath();
  };
  const radial = (a, b, stops) => {
    const g = ctx.createRadialGradient(c, c, a, c, c, b);
    stops.forEach(([at, col]) => g.addColorStop(at, col));
    return g;
  };
  // Enamel: glassy, a bright band across each, dark where it meets the metal.
  const amethyst = radial(Ra, Rb, [[0, '#1B0A40'], [0.16, '#4C1D95'], [0.5, '#7C3AED'], [0.66, '#C79BFF'], [0.76, '#9455F4'], [1, '#2A0F63']]);
  const onyx = radial(Ra, Rb, [[0, '#020105'], [0.25, '#0A0714'], [0.56, '#120D22'], [0.68, '#3A3058'], [0.76, '#120D22'], [1, '#030206']]);
  for (let i = 0; i < N; i++) {
    const a0 = -Math.PI / 2 + (i + u) * step;
    ctx.beginPath();
    ctx.arc(c, c, Rb, a0, a0 + step);
    ctx.arc(c, c, Ra, a0 + step, a0, true);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? amethyst : onyx;
    ctx.fill();
  }
  // Inlays: a silver star in the onyx, a pale lozenge in the amethyst.
  const mid = (Ra + Rb) / 2;
  for (let i = 0; i < N; i++) {
    const a = -Math.PI / 2 + (i + u + 0.5) * step;
    const [x, y] = polar(c, c, mid, a);
    if (i % 2) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-4.4 * k, 0);
      ctx.lineTo(0, -2.6 * k);
      ctx.lineTo(4.4 * k, 0);
      ctx.lineTo(0, 2.6 * k);
      ctx.closePath();
      ctx.fillStyle = 'rgba(30,11,69,0.75)';
      ctx.fill();
      ctx.lineWidth = 0.9 * k;
      ctx.strokeStyle = 'rgba(243,232,255,0.9)';
      ctx.stroke();
      ctx.restore();
    } else {
      star4(ctx, x, y, 4.2 * k, a, 0.2);
      ctx.fillStyle = '#E5E7EB';
      ctx.fill();
      ctx.lineWidth = 0.6 * k;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.stroke();
    }
  }
  // Silver dividers.
  for (let i = 0; i < N; i++) {
    const a = -Math.PI / 2 + (i + u) * step;
    const p0 = polar(c, c, Ra, a);
    const p1 = polar(c, c, Rb, a);
    ctx.beginPath();
    ctx.moveTo(...p0);
    ctx.lineTo(...p1);
    ctx.lineWidth = 3.4 * k;
    ctx.strokeStyle = '#05030A';
    ctx.stroke();
    ctx.lineWidth = 1.5 * k;
    ctx.strokeStyle = '#E5E7EB';
    ctx.stroke();
  }
  // The metal: a bright inner bezel and a darker outer rail.
  band(R1, Ra);
  ctx.fillStyle = radial(R1, Ra, [[0, '#07050D'], [0.25, '#4B4A5C'], [0.55, '#EEF0F4'], [0.75, '#8F92A3'], [1, '#12101C']]);
  ctx.fill();
  band(Rb, Rc);
  ctx.fillStyle = radial(Rb, Rc, [[0, '#07050D'], [0.18, '#3A3850'], [0.42, '#C9CCD6'], [0.55, '#F4F5F8'], [0.7, '#77798C'], [0.88, '#1F1C2E'], [1, '#07050D']]);
  ctx.fill();
  // Knurling on the rail: three notches a segment, turning with it.
  for (let i = 0; i < N * 3; i++) {
    const a = -Math.PI / 2 + (i / 3 + u) * step;
    ctx.beginPath();
    ctx.moveTo(...polar(c, c, Rb + 1.2 * k, a));
    ctx.lineTo(...polar(c, c, Rc - 1.2 * k, a));
    ctx.lineWidth = 0.9 * k;
    ctx.strokeStyle = 'rgba(10,6,20,0.45)';
    ctx.stroke();
  }
  // Light from the top left, shade at the bottom right; then the sheen, once round per loop.
  ctx.save();
  band(R1, Rc);
  ctx.clip();
  const lit = ctx.createConicGradient(-Math.PI * 0.75, c, c);
  lit.addColorStop(0, 'rgba(240,230,255,0.16)');
  lit.addColorStop(0.2, 'rgba(240,230,255,0)');
  lit.addColorStop(0.5, 'rgba(0,0,0,0.38)');
  lit.addColorStop(0.8, 'rgba(240,230,255,0)');
  lit.addColorStop(1, 'rgba(240,230,255,0.16)');
  ctx.fillStyle = lit;
  ctx.fillRect(c - Rc, c - Rc, Rc * 2, Rc * 2);
  const sheen = ctx.createConicGradient(TAU * t - Math.PI / 2, c, c);
  sheen.addColorStop(0, 'rgba(245,238,255,0)');
  sheen.addColorStop(0.03, 'rgba(245,238,255,0.8)');
  sheen.addColorStop(0.075, 'rgba(245,238,255,0)');
  sheen.addColorStop(0.5, 'rgba(245,238,255,0)');
  sheen.addColorStop(0.52, 'rgba(245,238,255,0.35)');
  sheen.addColorStop(0.55, 'rgba(245,238,255,0)');
  sheen.addColorStop(1, 'rgba(245,238,255,0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = sheen;
  ctx.fillRect(c - Rc, c - Rc, Rc * 2, Rc * 2);
  ctx.restore();
  const arc = (r, style, w) => {
    ctx.beginPath();
    ctx.arc(c, c, r, 0, TAU);
    ctx.strokeStyle = style;
    ctx.lineWidth = w;
    ctx.stroke();
  };
  arc(Ra, 'rgba(0,0,0,0.85)', 1.3 * k);
  arc(Rb, 'rgba(0,0,0,0.85)', 1.3 * k);
  arc(Ra + 1.3 * k, 'rgba(233,213,255,0.3)', 0.8 * k);
  arc(Rb - 1.3 * k, 'rgba(233,213,255,0.35)', 0.8 * k);
  arc(Rc, 'rgba(0,0,0,0.9)', 1.8 * k);
  arc(R1 - 0.4 * k, 'rgba(0,0,0,0.9)', 1.6 * k);
  // Milgrain: a row of tiny beads on the inner bezel.
  ctx.save();
  const beads = 132;
  const rBead = R1 + 1.8 * k;
  ctx.setLineDash([0.01, (TAU * rBead) / beads - 0.01]);
  ctx.lineCap = 'round';
  arc(rBead, 'rgba(255,255,255,0.75)', 1.5 * k);
  ctx.restore();
}

/** The pegs on the dividers and the marquee bulbs on the petals; the chase lights run through both. */
function pegs(ctx, t, o) {
  const { c, k, R2, u, step } = o;
  const glow = sprite('rgba(200,150,255,1)', 64);
  for (let i = 0; i < N; i++) {
    // A bulb in each petal.
    const am = -Math.PI / 2 + (i + u + 0.5) * step;
    const [bx, by] = polar(c, c, R2 + 7.4 * k, am);
    const on = chase(am, t);
    const rb = 2.9 * k;
    ctx.beginPath();
    ctx.arc(bx, by, rb + 1.2 * k, 0, TAU);
    ctx.fillStyle = '#07040E';
    ctx.fill();
    const glass = ctx.createRadialGradient(bx - rb * 0.35, by - rb * 0.4, 0, bx, by, rb);
    glass.addColorStop(0, `rgb(${lerp(200, 255, on) | 0},${lerp(170, 255, on) | 0},255)`);
    glass.addColorStop(0.5, `rgb(${lerp(150, 240, on) | 0},${lerp(80, 215, on) | 0},${lerp(240, 255, on) | 0})`);
    glass.addColorStop(1, `rgb(${lerp(46, 168, on) | 0},${lerp(16, 85, on) | 0},${lerp(101, 247, on) | 0})`);
    ctx.beginPath();
    ctx.arc(bx, by, rb, 0, TAU);
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.4 + 0.6 * on;
    const gs = (7 + 7 * on) * k;
    ctx.drawImage(glow, bx - gs, by - gs, gs * 2, gs * 2);
    ctx.restore();
  }
  for (let i = 0; i < N; i++) {
    const a = -Math.PI / 2 + (i + u) * step;
    const [x, y] = polar(c, c, R2 + 3.6 * k, a);
    // The lug the peg stands on.
    ctx.beginPath();
    ctx.arc(x, y, 5.8 * k, 0, TAU);
    const lug = ctx.createLinearGradient(x - 5 * k, y - 5 * k, x + 5 * k, y + 5 * k);
    lug.addColorStop(0, '#8E91A3');
    lug.addColorStop(0.5, '#2A2740');
    lug.addColorStop(1, '#0B0816');
    ctx.fillStyle = lug;
    ctx.fill();
    ctx.lineWidth = 1.3 * k;
    ctx.strokeStyle = '#05030A';
    ctx.stroke();
    // The peg: a polished silver ball.
    const r = 4.1 * k;
    const ball = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.05, x, y, r);
    ball.addColorStop(0, '#FFFFFF');
    ball.addColorStop(0.3, '#E5E7EB');
    ball.addColorStop(0.7, '#8387A0');
    ball.addColorStop(1, '#262238');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = ball;
    ctx.fill();
    const on = chase(a, t);
    if (on > 0.03) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = on;
      const gs = 9 * k;
      ctx.drawImage(glow, x - gs, y - gs, gs * 2, gs * 2);
      ctx.restore();
    }
  }
}

/** The chase lights themselves: two streaks of light round the rim, each with a tail. */
function comets(ctx, t, o) {
  const { c, k, R2 } = o;
  const g = ctx.createConicGradient(-TAU * t, c, c);
  for (const base of [0, 0.5]) {
    g.addColorStop(base, 'rgba(225,200,255,0.95)');
    g.addColorStop(base + 0.03, 'rgba(200,160,255,0.6)');
    g.addColorStop(base + 0.1, 'rgba(168,110,250,0.28)');
    g.addColorStop(base + 0.22, 'rgba(140,80,240,0.07)');
    g.addColorStop(base + 0.34, 'rgba(140,80,240,0)');
    g.addColorStop(base + 0.488, 'rgba(225,200,255,0)');
    g.addColorStop(base + 0.499, 'rgba(225,200,255,0.95)');
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = g;
  ctx.lineCap = 'butt';
  for (const [w, al] of [[9, 0.3], [4, 0.5], [1.4, 0.9]]) {
    ctx.globalAlpha = al;
    ctx.lineWidth = w * k;
    ctx.beginPath();
    ctx.arc(c, c, R2 + 4.5 * k, 0, TAU);
    ctx.stroke();
  }
  // A bright head on each.
  const head = sprite('rgba(255,245,255,1)', 64);
  for (const half of [0, 0.5]) {
    const [x, y] = polar(c, c, R2 + 4.5 * k, -TAU * t + half * TAU);
    const s = 8 * k;
    ctx.globalAlpha = 0.8;
    ctx.drawImage(head, x - s, y - s, s * 2, s * 2);
    glint(ctx, x, y, 8 * k, 0.9);
  }
  ctx.restore();
}

/** The card's gem in a silver setting at the bottom of the wheel (the wheel turns behind it). */
function gem(ctx, t, o) {
  const { c, k, R1, R2, color } = o;
  const x = c;
  const y = c + (R1 + R2) / 2 + 1 * k;
  const s = 6 * k;
  // The setting.
  const set = ctx.createLinearGradient(x - 10 * k, y - 10 * k, x + 10 * k, y + 10 * k);
  set.addColorStop(0, '#FFFFFF');
  set.addColorStop(0.35, '#B9BCC9');
  set.addColorStop(0.7, '#4C4A60');
  set.addColorStop(1, '#151222');
  ctx.beginPath();
  ctx.moveTo(x, y - 11.5 * k);
  ctx.lineTo(x + 10 * k, y);
  ctx.lineTo(x, y + 12 * k);
  ctx.lineTo(x - 10 * k, y);
  ctx.closePath();
  ctx.fillStyle = set;
  ctx.fill();
  ctx.lineWidth = 1.5 * k;
  ctx.strokeStyle = '#05030A';
  ctx.stroke();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.5 + 0.25 * wave(t, 2);
  ctx.drawImage(sprite('rgba(190,120,255,1)', 64), x - s * 2.6, y - s * 2.6, s * 5.2, s * 5.2);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.15);
  ctx.lineTo(s, 0);
  ctx.lineTo(0, s * 1.2);
  ctx.lineTo(-s, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(-s, -s, s, s);
  g.addColorStop(0, '#F5EDFF');
  g.addColorStop(0.38, color);
  g.addColorStop(1, '#2E1065');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.2 * k;
  ctx.strokeStyle = '#0B0616';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.15);
  ctx.lineTo(0, s * 1.2);
  ctx.moveTo(-s, 0);
  ctx.lineTo(s, 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 0.8 * k;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.3, -s * 0.4, s * 0.2, s * 0.11, -0.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

const PIPS = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.24, 0.24], [0.5, 0.5], [0.76, 0.76]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
};

/** A die seen from a corner: three faces of pale amethyst, dark pips. Centred on the origin, edge s. */
function die(ctx, s, k, faces) {
  const h = s * 0.866;
  const T = [0, -s];
  const UR = [h, -s / 2];
  const LR = [h, s / 2];
  const B = [0, s];
  const LL = [-h, s / 2];
  const UL = [-h, -s / 2];
  const C = [0, 0];
  const quad = (pts, fill) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  // The body first, as a rounded dark outline.
  ctx.lineJoin = 'round';
  ctx.beginPath();
  [T, UR, LR, B, LL, UL].forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
  ctx.closePath();
  ctx.lineWidth = 4.4 * k;
  ctx.strokeStyle = '#090513';
  ctx.stroke();
  const top = ctx.createLinearGradient(0, -s, 0, 0);
  top.addColorStop(0, '#FFFFFF');
  top.addColorStop(1, '#E4D4FF');
  const left = ctx.createLinearGradient(-h, -s / 2, 0, s);
  left.addColorStop(0, '#C9A8FF');
  left.addColorStop(1, '#8B4DF2');
  const right = ctx.createLinearGradient(0, 0, h, s / 2);
  right.addColorStop(0, '#6D2FD8');
  right.addColorStop(1, '#3A1583');
  ctx.lineWidth = 2 * k;
  for (const [pts, fill] of [[[T, UR, C, UL], top], [[UL, C, B, LL], left], [[C, UR, LR, B], right]]) {
    quad(pts, fill);
    ctx.strokeStyle = fill;
    ctx.stroke();
  }
  // Lit edges where the faces meet.
  ctx.beginPath();
  ctx.moveTo(...UL);
  ctx.lineTo(...C);
  ctx.lineTo(...UR);
  ctx.moveTo(...C);
  ctx.lineTo(...B);
  ctx.lineWidth = 1 * k;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.stroke();
  // Pips, laid on each face.
  const lay = [
    [T, UR, UL, faces[0], '#3B1578'],
    [UL, C, LL, faces[1], '#2A0F63'],
    [C, UR, B, faces[2], '#F1E7FF'],
  ];
  for (const [O, A, Bp, n, col] of lay) {
    ctx.save();
    ctx.transform(A[0] - O[0], A[1] - O[1], Bp[0] - O[0], Bp[1] - O[1], O[0], O[1]);
    ctx.fillStyle = col;
    for (const [px, py] of PIPS[n]) {
      ctx.beginPath();
      ctx.arc(px, py, n === 1 ? 0.15 : 0.105, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** A pair of dice resting against the bottom of the wheel, rocking a little. */
function dice(ctx, t, o) {
  const { c, k, R2 } = o;
  const pair = [
    { a: 90 + 13.5, r: 20, s: 13, tilt: -16, faces: [1, 2, 3], ph: 0 },
    { a: 90 - 13.5, r: 19, s: 12, tilt: 14, faces: [4, 1, 2], ph: 0.5 },
  ];
  for (const d of pair) {
    const bob = wave(t, 1, d.ph);
    const [x, y] = polar(c, c, R2 + (d.r + 0.8 * bob) * k, d.a * DEG);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55 + 0.15 * wave(t, 2, d.ph);
    const gs = d.s * 2.3 * k;
    ctx.drawImage(sprite('rgba(170,100,255,1)', 64), x - gs, y - gs, gs * 2, gs * 2);
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((d.tilt + 3 * bob) * DEG);
    die(ctx, d.s * k, k, d.faces);
    ctx.restore();
  }
}

/** How far the flapper is pushed over (radians) and how lately it was let go (0..1, 1 = just now). */
function flapper(o) {
  const pitch = (o.step * (o.R2 + 3.6 * o.k)) / o.k; // peg to peg along the rim, in design pixels
  const reach = 7.3; // a peg touches the flapper's flank this far before the top
  const past = 2.5; // and lets it go this far after
  const arm = 21.4; // from the pivot down to the pegs
  const w = frac(o.u + reach / pitch);
  const push = (reach + past) / pitch;
  if (w < push) return { angle: Math.asin((w * pitch) / arm), snap: 0 };
  const x = Math.min(1, (w - push) / 0.5);
  const max = Math.asin((reach + past) / arm);
  return { angle: max * Math.exp(-5 * x) * Math.cos(TAU * 2.25 * x) * (1 - x), snap: Math.pow(1 - x, 4) };
}

/** A blade of the crest: a tapered silver leaf, faceted along its ridge, curling by bend. */
function blade(ctx, len, w, bend) {
  const tipY = -bend * len;
  const top = ctx.createLinearGradient(0, 0, len, tipY);
  top.addColorStop(0, '#6F7286');
  top.addColorStop(0.45, '#F4F5F8');
  top.addColorStop(1, '#C9B3F5');
  const low = ctx.createLinearGradient(0, 0, len, tipY);
  low.addColorStop(0, '#1C1830');
  low.addColorStop(0.5, '#6B6E84');
  low.addColorStop(1, '#5B2FB8');
  // Outline first.
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.25, -w, len * 0.7, -w * 0.7 + tipY * 0.6, len, tipY);
  ctx.bezierCurveTo(len * 0.7, w * 0.5 + tipY * 0.55, len * 0.25, w * 0.8, 0, 0);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#07040E';
  ctx.stroke();
  ctx.fillStyle = low;
  ctx.fill();
  // The upper facet.
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.25, -w, len * 0.7, -w * 0.7 + tipY * 0.6, len, tipY);
  ctx.quadraticCurveTo(len * 0.55, tipY * 0.4, 0, 0);
  ctx.fillStyle = top;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.quadraticCurveTo(len * 0.55, tipY * 0.4, len * 0.97, tipY * 0.98);
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.stroke();
  // An amethyst inlay along the lower facet.
  ctx.beginPath();
  ctx.moveTo(len * 0.2, w * 0.3);
  ctx.quadraticCurveTo(len * 0.5, w * 0.42 + tipY * 0.42, len * 0.82, tipY * 0.84 + w * 0.08);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = 'rgba(5,3,10,0.7)';
  ctx.stroke();
  ctx.lineWidth = 0.7;
  ctx.strokeStyle = '#C084FC';
  ctx.stroke();
}

/**
 * The fixed part at the top: a silver crest fanning out along the wheel, the flapper's housing with an
 * amethyst at its pivot, and the flapper itself, reaching down over the rim, knocked aside by each peg
 * and springing back.
 */
function pointer(ctx, t, o) {
  const { c, k, R2 } = o;
  const { angle, snap } = flapper(o);
  ctx.save();
  ctx.translate(c, c - R2);
  ctx.scale(k, k);
  // The fan: three blades a side, the lowest lying along the wheel.
  const fan = [
    { a: 86, len: 54, w: 9, bend: -0.2 },
    { a: 67, len: 39, w: 9.5, bend: -0.1 },
    { a: 48, len: 22, w: 8, bend: 0 },
  ];
  for (const side of [-1, 1]) {
    for (const [i, f] of fan.entries()) {
      ctx.save();
      ctx.translate(side * 8, -20);
      ctx.rotate((-90 + side * (f.a + 1.2 * wave(t, 2, i * 0.15))) * DEG);
      ctx.scale(1, side);
      blade(ctx, f.len, f.w, f.bend);
      ctx.restore();
    }
  }
  // The housing: a keystone of silver with an enamel panel.
  const plate = () => {
    ctx.beginPath();
    ctx.moveTo(-12, -12.5);
    ctx.quadraticCurveTo(0, -10.5, 12, -12.5);
    ctx.lineTo(17, -22);
    ctx.quadraticCurveTo(16, -32, 7.5, -34.5);
    ctx.lineTo(0, -39.5);
    ctx.lineTo(-7.5, -34.5);
    ctx.quadraticCurveTo(-16, -32, -17, -22);
    ctx.closePath();
  };
  const silver = ctx.createLinearGradient(-15, -38, 13, -11);
  silver.addColorStop(0, '#FFFFFF');
  silver.addColorStop(0.3, '#C3C6D2');
  silver.addColorStop(0.55, '#6A6C82');
  silver.addColorStop(0.8, '#B5B8C6');
  silver.addColorStop(1, '#2A2740');
  plate();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#05030A';
  ctx.stroke();
  ctx.fillStyle = silver;
  ctx.fill();
  ctx.save();
  ctx.translate(0, -25);
  ctx.scale(0.74, 0.74);
  ctx.translate(0, 25);
  plate();
  const enamel = ctx.createLinearGradient(0, -38, 0, -11);
  enamel.addColorStop(0, '#6D2FD8');
  enamel.addColorStop(0.5, '#2E1065');
  enamel.addColorStop(1, '#120628');
  ctx.fillStyle = enamel;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(5,3,10,0.9)';
  ctx.stroke();
  ctx.restore();
  // The flapper: a silver dagger hinged at the amethyst, reaching over the rim into the enamel.
  ctx.save();
  ctx.translate(0, -25);
  ctx.rotate(-angle);
  const half = (sx, fill) => {
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(sx * 7.5, -2);
    ctx.quadraticCurveTo(sx * 6.5, 12, sx * 3.2, 21);
    ctx.lineTo(sx * 1.2, 31.5);
    ctx.quadraticCurveTo(sx * 0.6, 33.6, 0, 34.2);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  ctx.beginPath();
  ctx.moveTo(-7.5, -2);
  ctx.quadraticCurveTo(-6.5, 12, -3.2, 21);
  ctx.lineTo(-1.2, 31.5);
  ctx.quadraticCurveTo(0, 35.4, 1.2, 31.5);
  ctx.lineTo(3.2, 21);
  ctx.quadraticCurveTo(6.5, 12, 7.5, -2);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#05030A';
  ctx.stroke();
  const light = ctx.createLinearGradient(0, 0, 0, 34);
  light.addColorStop(0, '#C9CCD8');
  light.addColorStop(0.35, '#FFFFFF');
  light.addColorStop(1, '#D8C4FA');
  const shade = ctx.createLinearGradient(0, 0, 0, 34);
  shade.addColorStop(0, '#3E3C54');
  shade.addColorStop(0.5, '#8B8EA3');
  shade.addColorStop(1, '#5B3BA8');
  half(-1, light);
  half(1, shade);
  // An amethyst inlay down its length.
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.lineTo(2.7, 12);
  ctx.lineTo(0, 27);
  ctx.lineTo(-2.7, 12);
  ctx.closePath();
  const inlay = ctx.createLinearGradient(-2, 8, 2, 24);
  inlay.addColorStop(0, '#E9D5FF');
  inlay.addColorStop(0.4, '#A855F7');
  inlay.addColorStop(1, '#3B1578');
  ctx.fillStyle = inlay;
  ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = 'rgba(5,3,10,0.85)';
  ctx.stroke();
  ctx.restore();
  // The pivot: an amethyst cabochon in a silver collar.
  const collar = ctx.createLinearGradient(-8, -33, 8, -17);
  collar.addColorStop(0, '#FFFFFF');
  collar.addColorStop(0.5, '#9A9DB0');
  collar.addColorStop(1, '#201C32');
  ctx.beginPath();
  ctx.arc(0, -25, 7.4, 0, TAU);
  ctx.fillStyle = collar;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#05030A';
  ctx.stroke();
  const cab = ctx.createRadialGradient(-1.8, -27.2, 0.4, 0, -25, 5.5);
  cab.addColorStop(0, '#FFFFFF');
  cab.addColorStop(0.22, '#E9D5FF');
  cab.addColorStop(0.6, '#A855F7');
  cab.addColorStop(1, '#3B1578');
  ctx.beginPath();
  ctx.arc(0, -25, 5.3, 0, TAU);
  ctx.fillStyle = cab;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#12081F';
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.5 + 0.2 * wave(t, 2) + 0.3 * snap;
  ctx.drawImage(sprite('rgba(200,140,255,1)', 64), -15, -40, 30, 30);
  ctx.globalAlpha = 1;
  // The tick: a spark where the peg lets the flapper go.
  if (snap > 0.02) glint(ctx, 7, -5, 13 * snap, snap);
  ctx.restore();
}

/** Four-point stars glinting round the wheel. */
function glints(ctx, t, o) {
  const { c, k, R2 } = o;
  const rnd = seeded(23);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 22; i++) {
    const a = TAU * ((i + rnd() * 0.8) / 22);
    const r = R2 + lerp(9, 29, rnd()) * k;
    const age = lifeAt(t, 1 + Math.floor(rnd() * 3), rnd());
    const s = lerp(4, 11, rnd()) * k * Math.pow(Math.sin(Math.PI * age), 2);
    const [x, y] = polar(c, c, r, a);
    glint(ctx, x, y, s, 0.95);
  }
  ctx.restore();
}

/** Stardust drifting round with the wheel. */
function dust(ctx, t, o) {
  const { c, k, R1, R2 } = o;
  const rnd = seeded(71);
  const mote = sprite('rgba(233,213,255,1)', 32);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 90; i++) {
    const a0 = TAU * rnd();
    const r0 = lerp(R1 + 2 * k, R2 + 30 * k, rnd());
    const phase = rnd();
    const age = lifeAt(t, 1 + Math.floor(rnd() * 2), phase);
    const a = a0 + 0.22 * age;
    const r = r0 + lerp(-4, 8, rnd()) * k * age;
    const [x, y] = polar(c, c, r, a);
    const s = lerp(0.8, 2, rnd()) * k;
    ctx.globalAlpha = Math.sin(Math.PI * age) * (0.55 + 0.45 * Math.sin(TAU * (age * 5 + phase)));
    ctx.drawImage(mote, x - s * 3, y - s * 3, s * 6, s * 6);
  }
  ctx.restore();
}
})();
