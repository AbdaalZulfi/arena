import { useEffect } from 'react';

import { seriesLabel, useTournaments } from '@/src/core/tournaments/api';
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
  const tournaments = useTournaments(seriesId !== undefined ? leagueId : null).data;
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
  const tournament = tournaments?.find((t) => t.series.some((s) => s.id === seriesId));
  const series = tournament?.series.find((s) => s.id === seriesId);
  return (
    <SmokeReveal
      boot={boot}
      leagueId={leagueId}
      left={heroOf(left)}
      right={heroOf(right)}
      leftId={left}
      rightId={right}
      leftName={nameOf(left)}
      rightName={nameOf(right)}
      roleName={role}
      matchNo={Math.max(0, ...boot.matches.map((m) => m.matchNo)) + 1}
      title={tournament?.title}
      stage={tournament && series ? `${seriesLabel(tournament, series)} · ${role}` : null}
      barHeight={layout.barHeight}
      bottomHeight={layout.bottomHeight}
      compact={layout.compact}
      onCovered={onCovered}
      onDone={onDone}
    />
  );
}
