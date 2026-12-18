// Jester: "Have a Nice Day". A harlequin ring in glossy magenta and violet enamel with rosy chrome trim,
// a jester's collar of enamel points and bells hanging off its lower half, and at the top a winking,
// grinning face in a two-tailed cap. Confetti diamonds tumble round it, four-point sparkles pop in turn.
// Pinks, magenta, violet and a little cyan: no yellow, no gold.

(() => {
const DEG = Math.PI / 180;
const PALE = '#FBCFE8';
const PINK = '#EC4899';
const MAGENTA = '#A21CAF';
const DEEP = '#3B0764';
const CYAN = '#22D3EE';
const INK = '#1A0430';

/** Enamel colours: [shade, body, light]. */
const ENAMEL = {
  pink: ['#831843', '#EC4899', '#FBCFE8'],
  violet: ['#3B0764', '#9333EA', '#E9D5FF'],
  magenta: ['#701A75', '#C026D3', '#F5D0FE'],
  cyan: ['#155E75', '#22D3EE', '#CFFAFE'],
};

/** The collar's lit faces: lighter than the body, still full of colour. */
const POINT_LIGHT = { pink: '#F9A8D4', violet: '#C084FC', magenta: '#E879F9', cyan: '#67E8F9' };

registerTheme({
  id: 'jester',
  name: 'Jester',
  seconds: 4,
  fps: 24,
  draw(ctx, t, opts = {}) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    // Designed on a 512 canvas (the face's radius 188, the margin 68); everything scales with the canvas.
    const k = S / 512;
    const R2 = R1 + 17 * k;
    const o = { c, k, R1, R2, Rm: R1 + (R2 - R1) * 0.22 };

    backGlow(ctx, t, o);
    confetti(ctx, t, o, { seed: 23, per: 8, dir: -1, size: [2.8, 4.2], r: [8, 24], alpha: 0.8 });
    collar(ctx, t, o);
    ring(ctx, t, o);
    gem(ctx, t, { ...o, color: opts.gem ?? CYAN });
    emblem(ctx, t, o);
    confetti(ctx, t, o, { seed: 7, per: 9, dir: 1, size: [3.8, 6.2], r: [7, 24], alpha: 1 });
    sparkles(ctx, t, o);
    clearFace(ctx, c, c, R1, 0.5);
    fadeToEdge(ctx, 0.94);
  },
  /** Behind initials when there's no photo: a harlequin cloth drifting by, a magenta glow, sparkles. */
  inner(ctx, t) {
    const S = ctx.canvas.width;
    const c = S / 2;
    const R1 = FACE_R * c;
    const k = S / 512;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R1, 0, TAU);
    ctx.clip();
    ctx.fillStyle = '#2A0650';
    ctx.fillRect(0, 0, S, S);
    // The cloth: lozenges, drifting one whole lozenge per loop (so the loop is seamless).
    const w = 44 * k;
    const h = 70 * k;
    const dx = w * t;
    const dy = h * t;
    for (let row = -8; row <= 8; row++) {
      for (let col = -7; col <= 7; col++) {
        const x = c + col * w + dx - (((row % 2) + 2) % 2) * (w / 2) - w;
        const y = c + row * (h / 2) + dy - h / 2;
        ctx.beginPath();
        ctx.moveTo(x, y - h / 2);
        ctx.lineTo(x + w / 2, y);
        ctx.lineTo(x, y + h / 2);
        ctx.lineTo(x - w / 2, y);
        ctx.closePath();
        const g = ctx.createLinearGradient(x - w / 2, y - h / 2, x + w / 2, y + h / 2);
        g.addColorStop(0, '#7A1C8E');
        g.addColorStop(1, '#3F0A63');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = 'rgba(251,207,232,0.22)';
        ctx.lineWidth = 1 * k;
        ctx.stroke();
      }
    }
    // Dark in the middle for the initials, a magenta glow rising from below.
    const shade = ctx.createRadialGradient(c, c, R1 * 0.1, c, c, R1);
    shade.addColorStop(0, 'rgba(24,3,48,0.86)');
    shade.addColorStop(0.55, 'rgba(30,4,58,0.66)');
    shade.addColorStop(1, 'rgba(40,6,70,0.2)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, S, S);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.32 + 0.1 * wave(t, 2);
    ctx.drawImage(sprite('rgba(236,72,153,1)', 64), c - R1 * 1.1, c + R1 * 0.3, R1 * 2.2, R1 * 1.5);
    // Sparkles round the rim, popping in turn.
    const rnd = rng(71);
    for (let i = 0; i < 14; i++) {
      const a = TAU * (i / 14 + rnd() * 0.04);
      const [x, y] = polar(c, c, R1 * (0.68 + rnd() * 0.22), a);
      const age = lifeAt(t, 2, i / 14 + rnd() * 0.2);
      const pop = Math.sin(Math.PI * clamp01(age / 0.45));
      if (pop <= 0.01) continue;
      star(ctx, x, y, (5 + rnd() * 6) * k * pop, age * 1.2, i % 4 === 1 ? '#CFFAFE' : '#FFF1F8', i % 4 === 1 ? 'rgba(34,211,238,1)' : 'rgba(244,114,182,1)', pop);
    }
    ctx.restore();
  },
});

/** A seeded random that is well mixed from its first number on. */
function rng(n) {
  const r = seeded((Math.imul(n + 1, 2654435761) >>> 0) || 1);
  r();
  r();
  return r;
}

function backGlow(ctx, t, { c, R1 }) {
  const S = ctx.canvas.width;
  const pulse = 0.86 + 0.14 * wave(t, 2);
  const g = ctx.createRadialGradient(c, c, R1, c, c, c);
  g.addColorStop(0, 'rgba(236,72,153,0)');
  g.addColorStop(0.2, `rgba(244,114,182,${0.46 * pulse})`);
  g.addColorStop(0.48, `rgba(162,28,175,${0.36 * pulse})`);
  g.addColorStop(0.82, 'rgba(88,28,135,0.08)');
  g.addColorStop(1, 'rgba(59,7,100,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
}

/** A four-point sparkle with a soft halo. Expects 'lighter' compositing for the halo to glow. */
function star(ctx, x, y, r, turn, color, halo, alpha = 1) {
  if (r <= 0.2) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha * 0.8;
  ctx.drawImage(sprite(halo, 64), -r * 1.5, -r * 1.5, r * 3, r * 3);
  ctx.rotate(turn);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let q = 0; q < 4; q++) {
    const a = (q * TAU) / 4;
    const len = q % 2 ? r * 0.72 : r;
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.lineTo(Math.cos(a + TAU / 8) * r * 0.16, Math.sin(a + TAU / 8) * r * 0.16);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** A bell: a glossy enamel pearl with a dark outline and a glint. */
function bell(ctx, x, y, r, tone) {
  const [shade, body, light] = ENAMEL[tone];
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.08, x, y, r);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.25, light);
  g.addColorStop(0.62, body);
  g.addColorStop(1, shade);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(0.9, r * 0.24);
  ctx.strokeStyle = INK;
  ctx.stroke();
  // The bell's slit.
  ctx.beginPath();
  ctx.arc(x, y, r * 0.55, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.strokeStyle = 'rgba(26,4,48,0.55)';
  ctx.lineWidth = Math.max(0.6, r * 0.16);
  ctx.stroke();
}

/**
 * A point of the collar: enamel, base at the origin (hidden under the ring), pointing along +x, with
 * curved sides. One half lit, one in shade, a rosy chrome edge.
 */
function point(ctx, len, w, tone, k) {
  const [shade, body, light] = ENAMEL[tone];
  const half = (sign) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, (sign * w) / 2);
    ctx.quadraticCurveTo(len * 0.5, sign * w * 0.3, len, 0);
    ctx.closePath();
  };
  const lit = ctx.createLinearGradient(0, 0, len, 0);
  lit.addColorStop(0, shade);
  lit.addColorStop(0.4, body);
  lit.addColorStop(0.8, POINT_LIGHT[tone]);
  lit.addColorStop(1, light);
  half(-1);
  ctx.fillStyle = lit;
  ctx.fill();
  const dark = ctx.createLinearGradient(0, 0, len, 0);
  dark.addColorStop(0, INK);
  dark.addColorStop(0.5, shade);
  dark.addColorStop(1, body);
  half(1);
  ctx.fillStyle = dark;
  ctx.fill();
  // Outline.
  ctx.beginPath();
  ctx.moveTo(0, -w / 2);
  ctx.quadraticCurveTo(len * 0.5, -w * 0.3, len, 0);
  ctx.quadraticCurveTo(len * 0.5, w * 0.3, 0, w / 2);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.3 * k;
  ctx.strokeStyle = INK;
  ctx.stroke();
  // Chrome piping just inside the lit edge, and the crease.
  ctx.beginPath();
  ctx.moveTo(len * 0.08, -w / 2 + 2.2 * k);
  ctx.quadraticCurveTo(len * 0.5, -w * 0.3 + 2.2 * k, len - 3.5 * k, -0.5 * k);
  ctx.strokeStyle = 'rgba(255,241,248,0.8)';
  ctx.lineWidth = 1 * k;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(len * 0.1, 0);
  ctx.lineTo(len - 1 * k, 0);
  ctx.strokeStyle = 'rgba(26,4,48,0.45)';
  ctx.lineWidth = 0.9 * k;
  ctx.stroke();
}

/** The collar: enamel points fanning off the lower half of the ring, a bell swinging on every tip. */
function collar(ctx, t, o) {
  const { c, k, R2 } = o;
  const glow = { pink: sprite('rgba(244,114,182,1)', 32), cyan: sprite('rgba(34,211,238,1)', 32) };
  const row = (n, from, to, lens, w, tones, bells, phase) => {
    for (let i = 0; i < n; i++) {
      const p = n === 1 ? 0.5 : i / (n - 1);
      const deg = lerp(from, to, p);
      // Longest at the bottom, shorter up the sides.
      const len = lerp(lens[0], lens[1], Math.pow(Math.sin(Math.PI * p), 1.2)) * k;
      const sway = 2.6 * DEG * wave(t, 1, phase + p * 0.9);
      const [x, y] = polar(c, c, R2 - 5 * k, deg * DEG);
      const dir = deg * DEG + sway;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(dir);
      // Light comes from the upper left: on the left of the collar the lit half is the other one.
      if (deg > 90) ctx.scale(1, -1);
      point(ctx, len + 5 * k, w * k, tones[i % tones.length], k);
      ctx.restore();
      if (!bells) continue;
      const tone = bells[i % bells.length];
      const bx = x + Math.cos(dir) * (len + 6.5 * k);
      const by = y + Math.sin(dir) * (len + 6.5 * k);
      const r = (tone === 'cyan' ? 4.8 : 4.1) * k;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.45 + 0.25 * wave(t, 2, p * 1.7);
      ctx.drawImage(tone === 'cyan' ? glow.cyan : glow.pink, bx - r * 2.6, by - r * 2.6, r * 5.2, r * 5.2);
      ctx.restore();
      bell(ctx, bx, by, r, tone);
    }
  };
  // Behind: shorter violet points between the front ones.
  row(12, -9, 189, [9, 21], 36, ['violet'], null, 0.5);
  // In front: magenta and pink in turn, cyan and pink bells.
  row(13, -18, 198, [11, 27], 38, ['magenta', 'pink'], ['cyan', 'pink'], 0);
}

/** The ring: rosy chrome inside and on the rim, harlequin enamel between, a pulse running round. */
function ring(ctx, t, o) {
  const { c, k, R1, R2, Rm } = o;
  const band = (a, b) => {
    ctx.beginPath();
    ctx.arc(c, c, b, 0, TAU);
    ctx.arc(c, c, a, 0, TAU, true);
    ctx.closePath();
  };
  const fill = (a, b, stops) => {
    const g = ctx.createRadialGradient(c, c, a, c, c, b);
    stops.forEach(([at, col]) => g.addColorStop(at, col));
    band(a, b);
    ctx.fillStyle = g;
    ctx.fill();
  };
  const arc = (r, style, w) => {
    ctx.beginPath();
    ctx.arc(c, c, r, 0, TAU);
    ctx.strokeStyle = style;
    ctx.lineWidth = w;
    ctx.stroke();
  };
  const chrome = [[0, '#22063A'], [0.22, '#7E2A8F'], [0.44, '#FDE7F3'], [0.56, '#E879C6'], [0.74, '#86198F'], [1, '#260742']];
  const Ro = R2 + 2.6 * k; // the rim's outer edge
  const Re = R2 - 0.6 * k; // where the enamel meets the rim

  // Chrome: the rim and the inner band.
  fill(Re, Ro, chrome);
  fill(R1, Rm, chrome);
  // Violet enamel under the lozenges.
  fill(Rm, Re, [[0, '#12022A'], [0.22, '#4C1D95'], [0.5, '#7E22CE'], [0.64, '#C084FC'], [0.76, '#6B21A8'], [1, '#1A0436']]);

  // Lozenges of pink enamel, tip to tip; each flares as the pulse reaches it (two pulses, in turn).
  const n = 32;
  const mid = (Rm + Re) / 2;
  const da = TAU / n;
  const pinkG = ctx.createRadialGradient(c, c, Rm, c, c, Re);
  pinkG.addColorStop(0, '#831843');
  pinkG.addColorStop(0.25, '#DB2777');
  pinkG.addColorStop(0.52, '#F0559F');
  pinkG.addColorStop(0.65, '#FBCFE8');
  pinkG.addColorStop(0.76, '#EC4899');
  pinkG.addColorStop(1, '#9D174D');
  const glow = sprite('rgba(251,207,232,1)', 32);
  const hits = [];
  for (let i = 0; i < n; i++) {
    const a = i * da - Math.PI / 2 + da / 2;
    const since = lifeAt(t, 2, -(i + 0.5) / n);
    const hit = Math.max(Math.exp(-since * 7), Math.exp(-(1 - since) * 40));
    hits.push(hit);
    ctx.beginPath();
    ctx.moveTo(...polar(c, c, mid, a - da / 2));
    ctx.lineTo(...polar(c, c, Re - 0.6 * k, a));
    ctx.lineTo(...polar(c, c, mid, a + da / 2));
    ctx.lineTo(...polar(c, c, Rm + 0.6 * k, a));
    ctx.closePath();
    ctx.fillStyle = pinkG;
    ctx.fill();
    if (hit > 0.03) {
      ctx.fillStyle = `rgba(255,241,248,${hit * 0.75})`;
      ctx.fill();
    }
    ctx.lineWidth = 0.9 * k;
    ctx.strokeStyle = 'rgba(26,4,48,0.85)';
    ctx.stroke();
  }

  // Enamel is glass: a hard gloss line, then the room's light and a sheen that travels round.
  ctx.save();
  band(R1, Ro);
  ctx.clip();
  const lit = ctx.createConicGradient(-Math.PI * 0.75, c, c);
  lit.addColorStop(0, 'rgba(255,240,250,0.2)');
  lit.addColorStop(0.2, 'rgba(255,240,250,0)');
  lit.addColorStop(0.5, 'rgba(34,211,238,0.1)');
  lit.addColorStop(0.75, 'rgba(10,0,30,0.4)');
  lit.addColorStop(1, 'rgba(255,240,250,0.2)');
  ctx.fillStyle = lit;
  ctx.fillRect(c - Ro, c - Ro, Ro * 2, Ro * 2);
  const sheen = ctx.createConicGradient(TAU * t - Math.PI * 0.2, c, c);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.03, 'rgba(255,255,255,0.85)');
  sheen.addColorStop(0.07, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = sheen;
  ctx.fillRect(c - Ro, c - Ro, Ro * 2, Ro * 2);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const gloss = ctx.createConicGradient(-Math.PI * 0.75, c, c);
  gloss.addColorStop(0, 'rgba(255,255,255,0.8)');
  gloss.addColorStop(0.16, 'rgba(255,255,255,0.12)');
  gloss.addColorStop(0.5, 'rgba(255,255,255,0.3)');
  gloss.addColorStop(0.84, 'rgba(255,255,255,0.12)');
  gloss.addColorStop(1, 'rgba(255,255,255,0.8)');
  arc(mid + 2.6 * k, gloss, 1.3 * k);
  ctx.restore();

  // Outlines and bevels.
  arc(Ro + 0.5 * k, INK, 1.7 * k);
  arc(Re, 'rgba(26,4,48,0.9)', 1.2 * k);
  arc(Rm, 'rgba(26,4,48,0.9)', 1.3 * k);
  arc(R1 - 0.4 * k, 'rgba(14,2,28,0.92)', 1.6 * k);

  // A string of enamel beads round the rim: pink and pale in turn, a cyan one every eighth.
  const beads = 96;
  for (let i = 0; i < beads; i++) {
    const a = (i / beads) * TAU - Math.PI / 2;
    // Not under the face at the top or the gem's setting at the bottom.
    if (Math.abs(Math.sin(a)) > 0.985) continue;
    const [x, y] = polar(c, c, Ro + 3 * k, a);
    const tone = i % 8 === 4 ? 'cyan' : i % 2 ? 'pink' : 'magenta';
    const [shade, body, light] = ENAMEL[tone];
    const s = (tone === 'cyan' ? 3 : 2.5) * k;
    const g = ctx.createRadialGradient(x - s * 0.35, y - s * 0.4, s * 0.1, x, y, s);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.3, light);
    g.addColorStop(0.65, body);
    g.addColorStop(1, shade);
    ctx.beginPath();
    ctx.arc(x, y, s, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 0.9 * k;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  // A chrome stud where the lozenges touch; the pulse lights it.
  for (let i = 0; i < n; i++) {
    const a = i * da - Math.PI / 2;
    const [x, y] = polar(c, c, mid, a);
    const hit = Math.max(hits[i], hits[(i + n - 1) % n]);
    const s = 1.7 * k;
    ctx.beginPath();
    ctx.arc(x, y, s, 0, TAU);
    ctx.fillStyle = hit > 0.5 ? '#FFFFFF' : '#FBE4F1';
    ctx.fill();
    ctx.lineWidth = 0.8 * k;
    ctx.strokeStyle = INK;
    ctx.stroke();
    if (hit > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = hit;
      const gs = 7 * k;
      ctx.drawImage(glow, x - gs, y - gs, gs * 2, gs * 2);
      ctx.restore();
    }
  }
}

/**
 * Confetti: little enamel diamonds tumbling round the ring. Three identical sets a third of a turn apart,
 * turning a third of a turn per loop, so the loop closes exactly.
 */
function confetti(ctx, t, o, f) {
  const { c, k, R2 } = o;
  const tones = ['pink', 'cyan', 'violet', 'pink', 'magenta', 'cyan', 'pink'];
  for (let set = 0; set < 3; set++) {
    const rnd = rng(f.seed); // the same diamonds in every set
    for (let j = 0; j < f.per; j++) {
      const a0 = ((j + 0.2 + rnd() * 0.6) / f.per) * (TAU / 3);
      const phase = rnd();
      const a = a0 + (set * TAU) / 3 + f.dir * (TAU / 3) * t + 0.04 * wave(t, 2, phase);
      const r = R2 + lerp(f.r[0], f.r[1], rnd()) * k + 2 * k * wave(t, 1, phase);
      const s = lerp(f.size[0], f.size[1], rnd()) * k;
      const [x, y] = polar(c, c, r, a);
      const flip = Math.cos(TAU * (2 * t + phase)); // it tumbles: edge-on twice a turn
      const tone = tones[j % tones.length];
      const [shade, body, light] = ENAMEL[tone];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + TAU * t * f.dir + phase * TAU);
      ctx.scale(Math.max(0.14, Math.abs(flip)), 1);
      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.35);
      ctx.lineTo(s, 0);
      ctx.lineTo(0, s * 1.35);
      ctx.lineTo(-s, 0);
      ctx.closePath();
      const g = ctx.createLinearGradient(-s, -s, s, s);
      // Its face catches the light as it turns toward us.
      g.addColorStop(0, flip > 0 ? '#FFFFFF' : light);
      g.addColorStop(0.4, flip > 0 ? light : body);
      g.addColorStop(1, flip > 0 ? body : shade);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 1 * k;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.restore();
      if (f.alpha === 1) {
        // A glint as it faces us.
        const face = Math.pow(Math.max(0, flip), 6);
        if (face > 0.05) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          star(ctx, x, y, s * 2.2 * face, 0, '#FFFFFF', tone === 'cyan' ? 'rgba(34,211,238,1)' : 'rgba(244,114,182,1)', face);
          ctx.restore();
        }
      }
    }
  }
}

/** Sparkles round the ring, popping one after another (twice round per loop). */
function sparkles(ctx, t, o) {
  const { c, k, R2 } = o;
  const rnd = rng(301);
  const n = 16;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const a = TAU * ((i + 0.5) / n + (rnd() - 0.5) * 0.03) - Math.PI / 2;
    const r = R2 + (5 + rnd() * 17) * k;
    const size = (10 + rnd() * 9) * k;
    const cyan = i % 4 === 2;
    const age = lifeAt(t, 2, -i / n + rnd() * 0.05);
    const lasts = 0.36;
    if (age > lasts) continue;
    const p = age / lasts;
    // It snaps open, then shrinks away, turning a little.
    const pop = p < 0.25 ? smooth(p / 0.25) : Math.pow(1 - (p - 0.25) / 0.75, 1.4);
    const [x, y] = polar(c, c, r, a);
    star(ctx, x, y, size * pop, p * 0.9, cyan ? '#ECFEFF' : '#FFF5FA', cyan ? 'rgba(34,211,238,1)' : 'rgba(244,114,182,1)', Math.min(1, pop * 1.4));
  }
  // Tiny glitter between them.
  const dot = sprite('rgba(255,225,240,1)', 32);
  for (let i = 0; i < 40; i++) {
    const a = TAU * rnd();
    const r = R2 + (1 + rnd() * 24) * k;
    const age = lifeAt(t, 2 + Math.floor(rnd() * 3), rnd());
    const [x, y] = polar(c, c, r, a);
    const s = (1.6 + rnd() * 2) * k;
    ctx.globalAlpha = Math.pow(Math.sin(Math.PI * age), 6) * 0.9;
    ctx.drawImage(dot, x - s * 2, y - s * 2, s * 4, s * 4);
  }
  ctx.restore();
}

/**
 * The face at the top: a glossy pink grin in a two-tailed jester's cap, a bell on each tail. One eye is
 * shut in a wink (it opens for a moment each loop, then winks again), the tongue is out.
 */
function emblem(ctx, t, o) {
  const { c, k, R1, R2 } = o;
  const ox = c;
  const oy = c - (R1 + R2) / 2;
  const wobble = 4 * DEG * wave(t, 1, 0.1);
  // The winking eye opens briefly, once per loop.
  const open = smooth(clamp01((t - 0.58) / 0.05)) * (1 - smooth(clamp01((t - 0.74) / 0.05)));
  ctx.save();
  ctx.translate(ox, oy + 9 * k);
  ctx.rotate(wobble);
  ctx.translate(0, -8 * k);
  ctx.scale(k * 1.13, k * 1.13);
  const cy = -4.5;
  const r = 14.5;

  // The cap's tails, behind the head: magenta to the left, violet to the right.
  for (const side of [-1, 1]) {
    const [shade, body, light] = side < 0 ? ENAMEL.magenta : ENAMEL.violet;
    ctx.save();
    ctx.scale(side, 1);
    const g = ctx.createLinearGradient(6, -34, 40, -6);
    g.addColorStop(0, light);
    g.addColorStop(0.35, body);
    g.addColorStop(1, shade);
    ctx.beginPath();
    ctx.moveTo(-3, -17);
    ctx.bezierCurveTo(10, -39, 39, -36, 47.5, -12);
    ctx.bezierCurveTo(40, -22, 27, -22, 13, -8);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // A gloss line along the top of the tail, and two stitched bands.
    ctx.beginPath();
    ctx.moveTo(6, -26);
    ctx.bezierCurveTo(16, -34, 33, -32, 42, -19);
    ctx.strokeStyle = 'rgba(255,245,250,0.75)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(26,4,48,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(24, -33.5);
    ctx.lineTo(22, -18.5);
    ctx.moveTo(35, -29);
    ctx.lineTo(31, -19.5);
    ctx.stroke();
    ctx.restore();
  }
  // The bells on the tails swing.
  for (const side of [-1, 1]) {
    const swing = 1.6 * wave(t, 2, side < 0 ? 0 : 0.5);
    const bx = side * 48 + swing;
    const by = -8.5;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.6 + 0.2 * wave(t, 2, side * 0.25);
    ctx.drawImage(sprite('rgba(34,211,238,1)', 32), bx - 11, by - 11, 22, 22);
    ctx.restore();
    bell(ctx, bx, by, 4.6, 'cyan');
  }

  // The head: pink enamel, a chrome rim.
  ctx.beginPath();
  ctx.arc(0, cy, r + 1.6, 0, TAU);
  const rim = ctx.createLinearGradient(-r, cy - r, r, cy + r);
  rim.addColorStop(0, '#FFF1F8');
  rim.addColorStop(0.4, '#E78AC3');
  rim.addColorStop(1, '#5B1368');
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  const fg = ctx.createRadialGradient(-4.5, cy - 6, 1, 0, cy, r);
  fg.addColorStop(0, '#FFF1F8');
  fg.addColorStop(0.3, '#FBCFE8');
  fg.addColorStop(0.7, '#F472B6');
  fg.addColorStop(1, '#C0267D');
  ctx.beginPath();
  ctx.arc(0, cy, r, 0, TAU);
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = 'rgba(26,4,48,0.8)';
  ctx.stroke();

  // The cap's band across the brow, and its middle point with a bell.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, cy, r + 1.6, 0, TAU);
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(-20, cy - 7.5);
  ctx.quadraticCurveTo(0, cy - 12.5, 20, cy - 7.5);
  ctx.lineTo(20, cy - 22);
  ctx.lineTo(-20, cy - 22);
  ctx.closePath();
  const cap = ctx.createLinearGradient(-14, 0, 14, 0);
  cap.addColorStop(0, ENAMEL.magenta[1]);
  cap.addColorStop(0.5, ENAMEL.magenta[2]);
  cap.addColorStop(0.5, ENAMEL.violet[2]);
  cap.addColorStop(1, ENAMEL.violet[1]);
  ctx.fillStyle = cap;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-13.6, cy - 7.2);
  ctx.quadraticCurveTo(0, cy - 12.6, 13.6, cy - 7.2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.strokeStyle = '#FBE4F1';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-5.5, cy - r + 0.5);
  ctx.quadraticCurveTo(0, cy - r - 13, 5.5, cy - r + 0.5);
  ctx.closePath();
  const mp = ctx.createLinearGradient(-5, 0, 5, 0);
  mp.addColorStop(0, '#F9A8D4');
  mp.addColorStop(1, '#BE185D');
  ctx.fillStyle = mp;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = INK;
  ctx.stroke();
  bell(ctx, 0, cy - r - 8.5, 3.2, 'pink');

  // The open eye (our left), a brow cocked over it.
  ctx.fillStyle = DEEP;
  ctx.beginPath();
  ctx.ellipse(-5.6, cy - 1.6, 2.5, 3.3, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-6.4, cy - 2.8, 0.95, 0, TAU);
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.strokeStyle = DEEP;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-9.6, cy - 5.6);
  ctx.quadraticCurveTo(-6, cy - 8.2, -2.4, cy - 6.2);
  ctx.stroke();
  // The winking eye (our right).
  if (open > 0.02) {
    ctx.fillStyle = DEEP;
    ctx.beginPath();
    ctx.ellipse(5.6, cy - 1.6, 2.5, 3.3 * open, 0, 0, TAU);
    ctx.fill();
  }
  if (open < 0.98) {
    ctx.globalAlpha = 1 - open;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(2.6, cy - 0.4);
    ctx.quadraticCurveTo(5.8, cy - 4.6, 9.2, cy - 0.8);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // The grin: wide, lopsided, teeth showing, tongue out at the corner.
  ctx.beginPath();
  ctx.moveTo(-8.4, cy + 3.4);
  ctx.quadraticCurveTo(0.5, cy + 6.2, 9.4, cy + 1.8);
  ctx.quadraticCurveTo(7, cy + 11.6, -1, cy + 11);
  ctx.quadraticCurveTo(-6.6, cy + 10.2, -8.4, cy + 3.4);
  ctx.closePath();
  ctx.fillStyle = '#3B0764';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(-9, cy + 2);
  ctx.quadraticCurveTo(0.5, cy + 8.6, 10, cy);
  ctx.lineTo(10, cy - 3);
  ctx.lineTo(-9, cy - 3);
  ctx.closePath();
  ctx.fill();
  // The tongue, wagging.
  const wag = 0.6 * wave(t, 4);
  ctx.fillStyle = '#F43F8E';
  ctx.beginPath();
  ctx.ellipse(3.6 + wag, cy + 10.4, 4, 3.4, 0.2, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(131,24,67,0.8)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(3.6 + wag, cy + 8);
  ctx.lineTo(3.9 + wag, cy + 11.5);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = DEEP;
  ctx.lineWidth = 1.3;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // A smirk line at the corner, a blush, and the enamel's gloss.
  ctx.beginPath();
  ctx.moveTo(9.4, cy + 1.8);
  ctx.quadraticCurveTo(10.8, cy + 0.6, 10.4, cy - 0.8);
  ctx.stroke();
  ctx.fillStyle = 'rgba(219,39,119,0.4)';
  ctx.beginPath();
  ctx.ellipse(-9.4, cy + 3.2, 2.4, 1.6, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-7.6, cy - 9.6 + 5, 3.4, 1.5, -0.6, 0, TAU);
  ctx.fill();
  ctx.restore();

  // The wink goes "ting": a sparkle by the eye as it shuts, and a small one that lingers.
  const ting = Math.pow(Math.max(0, Math.cos(TAU * (t - 0.84))), 12);
  const idle = 0.3 + 0.15 * wave(t, 3);
  const power = Math.max(ting, idle);
  ctx.save();
  ctx.translate(ox, oy + 9 * k);
  ctx.rotate(wobble);
  ctx.globalCompositeOperation = 'lighter';
  star(ctx, 15 * k, -22.5 * k, 12 * k * power, TAU * t, '#FFFFFF', 'rgba(34,211,238,1)', Math.min(1, power * 1.5));
  ctx.restore();
}

/** The card's gem, set in rosy chrome at the bottom of the ring. */
function gem(ctx, t, o) {
  const { c, k, R1, R2, color } = o;
  const x = c;
  const y = c + (R1 + R2) / 2 + 1 * k;
  const s = 5.6 * k;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.75);
  ctx.lineTo(s * 1.55, 0);
  ctx.lineTo(0, s * 1.95);
  ctx.lineTo(-s * 1.55, 0);
  ctx.closePath();
  const sg = ctx.createLinearGradient(-s, -s * 1.5, s, s * 1.5);
  sg.addColorStop(0, '#FFF1F8');
  sg.addColorStop(0.35, '#E78AC3');
  sg.addColorStop(0.7, '#86198F');
  sg.addColorStop(1, '#2E0A4E');
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.lineWidth = 1.4 * k;
  ctx.strokeStyle = INK;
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
  ctx.lineTo(s * 0.82, 0);
  ctx.lineTo(0, s * 1.08);
  ctx.lineTo(-s * 0.82, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(-s, -s, s, s);
  g.addColorStop(0, '#ECFEFF');
  g.addColorStop(0.35, color);
  g.addColorStop(1, '#3B0764');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.2 * k;
  ctx.strokeStyle = INK;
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
