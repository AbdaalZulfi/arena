import { useEffect } from 'react';

import type { MatchRevealProps } from '@/src/core/tournaments/openMatch';
import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { useMatchLayout } from '@/src/games/mlbb/screens/MatchPoster';
import { useFaceOffHeroes } from '@/src/games/mlbb/tournaments/api';
import { SmokeReveal } from '@/src/games/mlbb/tournaments/SmokeReveal';

/** The smoke over the app for one match: it loads what the match screen needs while it plays. */
export function MatchReveal({ match, onCovered, onDone }: MatchRevealProps) {
  const { leagueId, role, left, right, series: seriesId } = match;
  const boot = useMlbbBootstrap(leagueId).data;
  const picked = useFaceOffHeroes(leagueId, seriesId ?? null).data;
  const layout = useMatchLayout();

  // Nothing to show it with (not loaded yet): just open the match.
  const empty = !boot;
  useEffect(() => {
    if (!empty) return;
    onCovered();
    onDone();
  }, [empty, onCovered, onDone]);
  if (!boot) return null;

  const nameOf = (id: number) => boot.core.members.find((m) => m.userId === id)?.name ?? '?';
  const heroOf = (id: number) => {
    const hero = picked ? (id === picked.player1Id ? picked.hero1 : picked.hero2) : null;
    return hero == null ? null : (boot.heroes.find((h) => h.id === hero) ?? null);
  };
  return (
    <SmokeReveal
      boot={boot}
      left={heroOf(left)}
      right={heroOf(right)}
      leftName={nameOf(left)}
      rightName={nameOf(right)}
      roleName={role}
      barHeight={layout.barHeight}
      onCovered={onCovered}
      onDone={onDone}
    />
  );
}
