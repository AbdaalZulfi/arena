import { leader, standings, type StatsMatch } from '@arena/shared';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';

/** "Season 1 · 46 matches · Rauf leads 21–8" (PLAN.md 8.1). */
export function seasonLine(boot: MlbbBootstrap): string {
  const season = boot.core.season?.name ?? 'No season';
  const matches: StatsMatch[] = boot.matches.map((m) => ({
    matchNo: m.matchNo,
    role: m.role ?? null,
    player1Id: m.player1Id,
    character1Id: m.character1Id ?? null,
    player2Id: m.player2Id,
    character2Id: m.character2Id ?? null,
    winnerId: m.winnerId,
    score1: m.score1,
    score2: m.score2,
  }));
  const members = boot.core.members.filter((m) => m.active).map((m) => m.userId);
  const top = leader(standings(matches, members));
  const name = top ? boot.core.members.find((m) => m.userId === top.userId)?.name : null;
  const parts = [season, `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`];
  if (top && name) parts.push(`${name} leads ${top.wins}–${top.losses}`);
  return parts.join(' · ');
}
