import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { StatsMatch } from "../../src/stats/types";

const root = fileURLToPath(new URL("../../../../", import.meta.url));

function readCsv(path: string): Record<string, string>[] {
  const [header, ...lines] = readFileSync(root + path, "utf8").trim().split(/\r?\n/);
  const keys = header!.split(",");
  // Seed values contain no commas or quotes, so a plain split is enough.
  return lines.map((line) => {
    const values = line.split(",");
    return Object.fromEntries(keys.map((k, i) => [k, values[i] ?? ""]));
  });
}

/** People in league order, as the seed creates them (PLAN.md 6.5). */
export const ABDAAL = 1;
export const RAUF = 2;
export const ARSALAN = 3;
export const PLAYERS = [ABDAAL, RAUF, ARSALAN];
const personIds: Record<string, number> = { Abdaal: ABDAAL, Rauf: RAUF, Arsalan: ARSALAN };

const heroRows = readCsv("seed/mlbb/heroes.csv");
/** characterId -> hero name; ids follow heroes.csv order starting at 1. */
export const heroNames = new Map<number, string>(heroRows.map((row, i) => [i + 1, row["name"]!]));
const heroIds = new Map<string, number>(heroRows.map((row, i) => [row["name"]!, i + 1]));

export function heroId(name: string): number {
  const id = heroIds.get(name);
  if (id === undefined) throw new Error(`Unknown hero ${name}`);
  return id;
}

function person(name: string): number {
  const id = personIds[name];
  if (id === undefined) throw new Error(`Unknown player ${name}`);
  return id;
}

/** Season 1 from seed/mlbb/matches.csv, mapped the way the API will return it. */
export const seasonOne: StatsMatch[] = readCsv("seed/mlbb/matches.csv").map((row) => ({
  matchNo: Number(row["match_no"]),
  role: row["role"] || null,
  person1Id: person(row["player1"]!),
  character1Id: row["hero1"] ? heroId(row["hero1"]) : null,
  person2Id: person(row["player2"]!),
  character2Id: row["hero2"] ? heroId(row["hero2"]) : null,
  winnerId: person(row["winner"]!),
  score1: Number(row["p1_kills"]),
  score2: Number(row["p2_kills"]),
}));
