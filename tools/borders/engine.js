// Arena border studio: the shared drawing engine (runs in the browser, classic script).
//
// A border is drawn on a square canvas around a face: the centre circle (FACE_R of the size) stays clear
// for the player's photo. A theme draws one moment of its loop: draw(ctx, t, opts) with t in [0, 1).
// Everything that moves is periodic in t (integer frequencies only), so frame N wraps to frame 0 and the
// exported loop never jumps.

/* eslint-disable no-unused-vars */
const TAU = Math.PI * 2;
/**
 * The border's box (owner 2026-12-18: a border hugs the face, it never spills onto the page): the border
 * image is BOX times the face's diameter, and nothing is drawn outside it. The face is the centre circle.
 */
const BOX = 1.36;
const FACE_R = 1 / BOX;

/** Fades everything out toward the box's edge, so nothing is ever cut off hard by it. */
function fadeToEdge(ctx, from = 0.9) {
  const S = ctx.canvas.width;
  const c = S / 2;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createRadialGradient(c, c, c * from, c, c, c);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();
}

/** A seeded random: the same border every time it's rendered. */
function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

/** A periodic wave: k whole cycles per loop. */
const wave = (t, k = 1, phase = 0) => Math.sin(TAU * (k * t + phase));
/** Where in its own life a looping particle is: k lives per loop, offset by phase. */
const lifeAt = (t, k, phase) => {
  const x = k * t + phase;
  return x - Math.floor(x);
};
const lerp = (a, b, x) => a + (b - a) * x;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => x * x * (3 - 2 * x);

/** Colour stops [at, r, g, b, a] → an rgba string at x. */
function ramp(stops, x) {
  x = clamp01(x);
  for (let i = 1; i < stops.length; i++) {
    if (x <= stops[i][0]) {
      const [a0, ...c0] = stops[i - 1];
      const [a1, ...c1] = stops[i];
      const k = (x - a0) / (a1 - a0 || 1);
      const c = c0.map((v, j) => lerp(v, c1[j], k));
      return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${c[3].toFixed(3)})`;
    }
  }
  const last = stops[stops.length - 1];
  return `rgba(${last[1]},${last[2]},${last[3]},${last[4]})`;
}

/** A soft round sprite (radial falloff) in a colour, cached: particles are stamps of these. */
const spriteCache = new Map();
function sprite(color, size = 64) {
  const key = color + size;
  let c = spriteCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grd.addColorStop(0, color);
    grd.addColorStop(0.35, color.replace(/[\d.]+\)$/, (a) => `${(parseFloat(a) * 0.55).toFixed(3)})`));
    grd.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
    spriteCache.set(key, c);
  }
  return c;
}

/** Point on a circle around the centre (angles in radians, 0 = right, clockwise with y down). */
const polar = (cx, cy, r, a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];

/** Clears the photo's circle (anything drawn over it goes), with a soft inner shadow under the ring. */
function clearFace(ctx, cx, cy, r, shadow = 0.55) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
  ctx.restore();
  if (shadow > 0) {
    // The ring casts a little shadow onto the photo's edge: it sits on top, not beside it.
    ctx.save();
    const g = ctx.createRadialGradient(cx, cy, r * 0.86, cx, cy, r);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${shadow})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

/** Registry of themes: each theme file calls registerTheme. */
const THEMES = {};
function registerTheme(theme) {
  THEMES[theme.id] = theme;
}
