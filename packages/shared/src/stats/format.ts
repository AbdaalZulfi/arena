/** Display formats from PLAN.md 3.8. */

/** "72.4%" with one decimal; "–" when nothing has been played. */
export function formatWinPct(wins: number, played: number): string {
  if (played === 0) return "–";
  return `${(Math.round((wins / played) * 1000) / 10).toFixed(1)}%`;
}

/** kills / deaths with two decimals; when deaths = 0, the kills themselves. */
export function formatKd(kills: number, deaths: number): string {
  if (deaths === 0) return String(kills);
  return (Math.round((kills / deaths) * 100) / 100).toFixed(2);
}
