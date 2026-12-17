/**
 * What the season band on Stats shows (PLAN.md 8.4, user decision 2026-12-17): when the current season
 * ends and a live countdown to it. The last seven days get louder; a season past its date that is still
 * open is being held by a live tournament.
 */
export type SeasonClock =
  | { kind: "none" }
  | { kind: "held" }
  | { kind: "counting"; lastWeek: boolean; days: number; clock: string };

const DAY = 86_400_000;

export function seasonClock(endsAt: string | null | undefined, endedAt: string | null | undefined, now: number): SeasonClock {
  if (endedAt || !endsAt) return { kind: "none" };
  const end = Date.parse(endsAt);
  if (Number.isNaN(end)) return { kind: "none" };
  const left = end - now;
  if (left <= 0) return { kind: "held" };
  const s = Math.floor(left / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    kind: "counting",
    lastWeek: left <= 7 * DAY,
    days: Math.floor(s / 86_400),
    clock: `${pad(Math.floor(s / 3600) % 24)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`,
  };
}
