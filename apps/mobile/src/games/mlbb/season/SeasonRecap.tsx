import { useMemo } from 'react';

import { recapPages, type Page } from '@/src/games/mlbb/season/pages';
import { PosterWithShare, seasonPoster } from '@/src/games/mlbb/season/SeasonPoster';
import { StoryPlayer } from '@/src/games/mlbb/season/StoryPlayer';
import { useSeason } from '@/src/games/mlbb/season/useSeason';

interface Props {
  leagueId: number;
  seasonId: number;
  userId: number;
  onClose: () => void;
}

/**
 * The season recap (PLAN.md 8.8, user pick 2026-12-16): your season in a few poster pages; the last page
 * is your poster, to share.
 */
export function SeasonRecap({ leagueId, seasonId, userId, onClose }: Props) {
  const { view, loading } = useSeason(leagueId, seasonId, userId);
  const pages = useMemo<Page[] | null>(() => (view ? recapPages(view, userId) : null), [view, userId]);
  return (
    <StoryPlayer pages={pages} loading={loading} failed="Couldn't load the season." onClose={onClose}
      poster={(maxHeight) => view && <PosterWithShare poster={seasonPoster(view)} maxHeight={maxHeight} />} />
  );
}
