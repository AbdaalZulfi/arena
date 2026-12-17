/**
 * The wheel draw (PLAN.md 3.7) and the angle maths for the animation (PLAN.md 8.1). Pure: the
 * random source is passed in, so tests are deterministic.
 */

/** Returns a number in [0, 1), like Math.random. */
export type Random = () => number;

export interface Pair<P> {
  left: P;
  right: P;
}

export interface Draw<R, P> {
  role: R;
  roleIndex: number;
  pair: Pair<P>;
  /** Index into unorderedPairs(players), i.e. the inner disc slice. */
  pairIndex: number;
}

/**
 * Every unordered pair, in list order. Who comes first (the name on top of the wheel slice) goes
 * round the list like a circle, so everyone tops their share:
 * 3 players → [a,b], [c,a], [b,c]; 4 → [a,b], [a,c], [d,a], [b,c], [b,d], [c,d].
 */
export function unorderedPairs<P>(players: readonly P[]): [P, P][] {
  const n = players.length;
  const pairs: [P, P][] = [];
  players.forEach((a, i) => {
    players.slice(i + 1).forEach((b, k) => {
      // Forward round the circle from a to b is k+1 steps; past halfway, b leads instead.
      pairs.push(k + 1 > n / 2 ? [b, a] : [a, b]);
    });
  });
  return pairs;
}

function pick(random: Random, count: number): number {
  return Math.min(count - 1, Math.floor(random() * count));
}

/**
 * The fair draw's weights (PLAN.md 3.7): the pair that has met least gets 1, and each extra match a
 * pair has played makes it less likely (1/4, 1/9, 1/16…). Never 0, so any pair can still come up.
 */
export function fairWeights(met: readonly number[]): number[] {
  const least = Math.min(...met);
  return met.map((n) => 1 / (n - least + 1) ** 2);
}

function pickWeighted(random: Random, weights: readonly number[]): number {
  let left = random() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < weights.length; i++) {
    left -= weights[i]!;
    if (left < 0) return i;
  }
  return weights.length - 1;
}

/**
 * One spin: a role uniformly at random, independently a pair, then a coin flip for who stands on the
 * left. Every pair is equally likely, unless `met` says how often two players have met: then it's the
 * fair draw. Needs at least one role and two players.
 */
export function drawSpin<R, P>(
  roles: readonly R[],
  players: readonly P[],
  random: Random = Math.random,
  met?: (a: P, b: P) => number,
): Draw<R, P> {
  if (roles.length === 0) throw new Error("The wheel needs at least one role");
  const pairs = unorderedPairs(players);
  if (pairs.length === 0) throw new Error("The wheel needs at least two players");
  const roleIndex = pick(random, roles.length);
  const pairIndex = met ? pickWeighted(random, fairWeights(pairs.map(([a, b]) => met(a, b)))) : pick(random, pairs.length);
  const [a, b] = pairs[pairIndex]!;
  const swap = random() < 0.5;
  return { role: roles[roleIndex]!, roleIndex, pair: swap ? { left: b, right: a } : { left: a, right: b }, pairIndex };
}

/**
 * Where a ring must stop (in degrees, clockwise) so slice `index` of `count` sits under the pointer
 * at the top. Slices start at 12 o'clock and go clockwise, so slice i spans [i, i+1) × 360/count.
 * `jitter` in [0, 1) places the pointer inside the slice (kept away from its edges), so the wheel
 * doesn't always land dead centre.
 *
 * `from` is the ring's current angle; the result is at least `turns` full turns further in
 * `direction` (1 = clockwise, -1 = counter-clockwise).
 */
export function targetAngle(
  index: number,
  count: number,
  from: number,
  turns: number,
  direction: 1 | -1,
  jitter = 0.5,
): number {
  const slice = 360 / count;
  const within = slice * (0.15 + 0.7 * jitter); // stay 15% away from either edge
  // The point of the slice that should end up at 0° (the pointer), in the ring's own frame.
  const pointInSlice = index * slice + within;
  // Rotating the ring by θ clockwise moves its point p to (p + θ) mod 360; we want that to be 0.
  const restClockwise = mod(-pointInSlice, 360);
  if (direction === 1) {
    const base = from + turns * 360;
    return base + mod(restClockwise - base, 360);
  }
  const base = from - turns * 360;
  return base - mod(base - restClockwise, 360);
}

/** Which slice is under the pointer when the ring is rotated by `angle` degrees clockwise. */
export function sliceAtPointer(angle: number, count: number): number {
  const slice = 360 / count;
  return Math.floor(mod(-angle, 360) / slice) % count;
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}
