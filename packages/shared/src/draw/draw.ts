/**
 * The draw for the Play tab's dice (PLAN.md 3.7). Pure: the random source is passed in, so tests are
 * deterministic.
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
 * Every unordered pair, in list order. Who comes first (the name on the left before the coin flip) goes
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
 * One roll: a role uniformly at random, independently a pair, then a coin flip for who stands on the
 * left. Every pair is equally likely, unless `met` says how often two players have met: then it's the
 * fair draw. Needs at least one role and two players.
 */
export function drawSpin<R, P>(
  roles: readonly R[],
  players: readonly P[],
  random: Random = Math.random,
  met?: (a: P, b: P) => number,
): Draw<R, P> {
  if (roles.length === 0) throw new Error("The dice need at least one role");
  const pairs = unorderedPairs(players);
  if (pairs.length === 0) throw new Error("The dice need at least two players");
  const roleIndex = pick(random, roles.length);
  const pairIndex = met ? pickWeighted(random, fairWeights(pairs.map(([a, b]) => met(a, b)))) : pick(random, pairs.length);
  const [a, b] = pairs[pairIndex]!;
  const swap = random() < 0.5;
  return { role: roles[roleIndex]!, roleIndex, pair: swap ? { left: b, right: a } : { left: a, right: b }, pairIndex };
}

/**
 * What each player's die carries: the first two letters of their name, and a third only for players whose
 * first two are the same (owner 2027-01-01): the first letter after them that tells them all apart. Accents
 * are dropped; a name with no letter or digit the dice can carry is its place in the list.
 */
export function dieLetters(names: readonly string[]): string[] {
  const plain = names.map((name, i) => name.normalize("NFD").toUpperCase().replace(/[^A-Z0-9]/g, "") || String(i + 1));
  return plain.map((name) => {
    const two = name.slice(0, 2);
    const alike = plain.filter((other) => other.slice(0, 2) === two);
    if (alike.length === 1) return two;
    for (let at = 2; at < Math.max(...alike.map((other) => other.length)); at++) {
      if (new Set(alike.map((other) => other[at] ?? "")).size === alike.length) return two + (name[at] ?? "");
    }
    return two;
  });
}
