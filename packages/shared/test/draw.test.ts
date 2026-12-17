import { describe, expect, it } from "vitest";
import { drawSpin, fairWeights, sliceAtPointer, targetAngle, unorderedPairs } from "../src";

/** A tiny seeded generator (mulberry32) so the distribution tests are repeatable. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ROLES = ["Fighter", "Tank", "Assassin", "Mage", "Marksman", "Support"];

describe("unorderedPairs", () => {
  it("makes every unordered pair in list order, each player on top of their share", () => {
    expect(unorderedPairs(["A", "R", "S"])).toEqual([["A", "R"], ["S", "A"], ["R", "S"]]);
    const tops = unorderedPairs(["A", "B", "C", "D", "E"]).map(([top]) => top);
    for (const p of ["A", "B", "C", "D", "E"]) expect(tops.filter((t) => t === p)).toHaveLength(2);
    expect(unorderedPairs(["A", "B", "C", "D"])).toHaveLength(6);
    expect(unorderedPairs(["A"])).toEqual([]);
  });
});

describe("drawSpin", () => {
  it("draws a role and a pair, and swaps sides on a coin flip", () => {
    const fixed = (values: number[]) => () => values.shift()!;
    // roleIndex = floor(0.5*6)=3, pairIndex = floor(0.1*3)=0, swap (0.2 < 0.5)
    expect(drawSpin(ROLES, ["A", "R", "S"], fixed([0.5, 0.1, 0.2]))).toEqual({
      role: "Mage",
      roleIndex: 3,
      pair: { left: "R", right: "A" },
      pairIndex: 0,
    });
    // no swap
    expect(drawSpin(ROLES, ["A", "R", "S"], fixed([0.99, 0.99, 0.9])).pair).toEqual({ left: "R", right: "S" });
  });

  it("is uniform over roles, pairs and sides", () => {
    const random = seeded(42);
    const roles = new Map<string, number>();
    const pairs = new Map<number, number>();
    let lefts = 0;
    const n = 30_000;
    for (let i = 0; i < n; i++) {
      const d = drawSpin(ROLES, ["A", "R", "S"], random);
      roles.set(d.role, (roles.get(d.role) ?? 0) + 1);
      pairs.set(d.pairIndex, (pairs.get(d.pairIndex) ?? 0) + 1);
      if (d.pair.left === "A") lefts++;
    }
    for (const count of roles.values()) expect(count / n).toBeCloseTo(1 / 6, 1);
    for (const count of pairs.values()) expect(count / n).toBeCloseTo(1 / 3, 1);
    // "A" is in 2 of 3 pairs and on the left half the time: 1/3 of all draws.
    expect(lefts / n).toBeCloseTo(1 / 3, 1);
  });

  it("the fair draw favours pairs who have met less, without ruling anyone out", () => {
    const met: Record<string, number> = { ab: 17, ac: 14, bc: 15 };
    const key = (x: string, y: string) => [x, y].sort().join("");
    expect(fairWeights([17, 14, 15])).toEqual([1 / 16, 1, 1 / 4]);
    expect(fairWeights([3, 3, 3])).toEqual([1, 1, 1]);
    const seen: Record<string, number> = { ab: 0, ac: 0, bc: 0 };
    const spins = 13_000;
    for (let i = 0; i < spins; i++) {
      const d = drawSpin(["r"], ["a", "b", "c"], () => ((i * 0.61803398875) % 1), (x, y) => met[key(x, y)]!);
      seen[key(d.pair.left, d.pair.right)]!++;
    }
    expect(seen.ac! / spins).toBeCloseTo(16 / 21, 1);
    expect(seen.bc! / spins).toBeCloseTo(4 / 21, 1);
    expect(seen.ab).toBeGreaterThan(0);
  });

  it("refuses a wheel it can't spin", () => {
    expect(() => drawSpin([], ["A", "B"])).toThrow(/role/);
    expect(() => drawSpin(ROLES, ["A"])).toThrow(/two players/);
  });
});

describe("targetAngle", () => {
  it("lands the chosen slice under the pointer, clockwise and counter-clockwise", () => {
    for (const count of [1, 2, 3, 6, 7]) {
      for (let index = 0; index < count; index++) {
        for (const jitter of [0, 0.5, 0.999]) {
          const cw = targetAngle(index, count, 123, 5, 1, jitter);
          expect(sliceAtPointer(cw, count)).toBe(index);
          const ccw = targetAngle(index, count, -77, 6, -1, jitter);
          expect(sliceAtPointer(ccw, count)).toBe(index);
        }
      }
    }
  });

  it("turns at least the requested number of full turns in the right direction", () => {
    const cw = targetAngle(2, 6, 400, 5, 1);
    expect(cw - 400).toBeGreaterThanOrEqual(5 * 360);
    expect(cw - 400).toBeLessThan(6 * 360);
    const ccw = targetAngle(2, 6, 400, 6, -1);
    expect(400 - ccw).toBeGreaterThanOrEqual(6 * 360);
    expect(400 - ccw).toBeLessThan(7 * 360);
  });

  it("keeps the pointer away from slice edges", () => {
    const count = 6;
    for (const jitter of [0, 0.999]) {
      const angle = targetAngle(0, count, 0, 5, 1, jitter);
      const into = ((-angle % 360) + 360) % 360; // position inside the 60° slice
      expect(into).toBeGreaterThanOrEqual(0.15 * 60 - 1e-9);
      expect(into).toBeLessThanOrEqual(0.85 * 60 + 1e-9);
    }
  });
});
