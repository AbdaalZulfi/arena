import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { PlayingNow, PlayingNowIcon } from '@/src/games/mlbb/live';

/**
 * What's being played or picked right now, over the whole app instead of on the Play tab (owner
 * 2026-12-19: "not actually on the play tab, but rather in general the application... and then I can
 * just click on it"): the full cards, floated by core/shell/LiveNow on every screen size. A tap opens
 * the match (to play if it's yours, to watch if not). Nothing when nothing is on, or when they've been
 * put away: then LiveIcon is in the header to bring them back.
 */
export function LiveBar({ leagueId }: { leagueId: number }) {
  const boot = useMlbbBootstrap(leagueId).data;
  return boot ? <PlayingNow leagueId={leagueId} boot={boot} /> : null;
}

export { PlayingNowIcon as LiveIcon };
