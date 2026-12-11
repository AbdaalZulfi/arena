import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { GameDefinition } from "../src";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const read = (path: string): string => readFileSync(root + path, "utf8");

describe("repo data the stats tests will build on", () => {
  it("mlbb.json matches the GameDefinition shape and default role order", () => {
    const game = JSON.parse(read("games/mlbb.json")) as GameDefinition;
    expect(game.id).toBe("mlbb");
    expect(game.defaultRoles.map((r) => r.name)).toEqual([
      "Fighter",
      "Tank",
      "Assassin",
      "Mage",
      "Marksman",
      "Support",
    ]);
    expect(new RegExp(game.matchRef.pattern).test("495691682190375505")).toBe(true);
  });

  it("seed CSVs have 46 matches and 133 heroes", () => {
    const rows = (path: string): string[] => read(path).trim().split(/\r?\n/).slice(1);
    expect(rows("seed/mlbb/matches.csv")).toHaveLength(46);
    expect(rows("seed/mlbb/heroes.csv")).toHaveLength(133);
  });
});
