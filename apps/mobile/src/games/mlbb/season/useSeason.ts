import { leader, seasonStory, standings, tournamentStory, type PlayerLine, type SeasonStory } from '@arena/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useApi } from '@/src/core/session/SessionProvider';
import { useTitleHolds, useTournaments } from '@/src/core/tournaments/api';
import { useMlbbBootstrap, useSeasonMatches } from '@/src/games/mlbb/api';
import { faceOf } from '@/src/games/mlbb/faces';
import { asStats } from '@/src/games/mlbb/asStats';
import type { InkGrid } from '@/src/ui/press/press';

/** Everything the recap and the poster say about one player's season. */
export interface SeasonView {
  league: string;
  season: { id: number; name: string; ended: boolean };
  /** They finished the season first (never while it's still going). */
  champion: boolean;
  name: string;
  story: SeasonStory;
  table: (PlayerLine & { name: string; champion: boolean })[];
  heroName: (id: number) => string;
  nameOf: (userId: number) => string;
  /** The poster's hero: the one they did best with, else their face. */
  posterHero: number | null;
  /** Titles they took this season. kept: still theirs when it ended. */
  taken: { title: string; kept: boolean }[];
  /** Titles they held when it ended (or hold now). */
  held: string[];
  /** A title somebody else holds, to go after. */
  target: { title: string; by: string } | null;
  /** The season's tournaments they played (not Challenges): how many, the titles they won, the finals they reached. */
  tournaments: { played: number; won: string[]; finals: number };
}

/** null data: that season or player isn't there. seasonId null: the current season. */
export function useSeason(leagueId: number, seasonId: number | null, userId: number) {
  const boot = useMlbbBootstrap(leagueId);
  const { matches, failed: seasonFailed } = useSeasonMatches(leagueId, boot.data, seasonId);
  const holds = useTitleHolds(leagueId);
  const tournaments = useTournaments(leagueId);
  // The titles are a bonus: without them (offline) the rest still shows.
  const settled = !holds.isPending && !tournaments.isPending;

  const view = useMemo<SeasonView | null>(() => {
    const data = boot.data;
    const season = data?.core.seasons.find((s) => (seasonId === null ? s.current : s.id === seasonId));
    const member = data?.core.members.find((m) => m.userId === userId);
    if (!data || !matches || !season || !member || !settled) return null;
    const played = asStats(matches);
    const heroNames = new Map(data.heroes.map((h) => [h.id, h.name]));
    const nameOf = (id: number) => data.core.members.find((m) => m.userId === id)?.name ?? 'A player';
    const rows = standings(played, data.core.members.map((m) => m.userId)).filter((r) => r.played > 0);
    // The server stored who won the season; the table leads with them even when two were level.
    const championId = season.current ? null : (season.championUserId ?? leader(rows)?.userId ?? null);
    const table = [...rows.filter((r) => r.userId === championId), ...rows.filter((r) => r.userId !== championId)];
    const story = seasonStory(played, userId, heroNames);

    const seasonOf = new Map((tournaments.data ?? []).map((t) => [t.id, t.seasonId]));
    const end = season.endedAt ? Date.parse(season.endedAt) : Infinity;
    const atEnd = (h: { since: string; until?: string | null }) => Date.parse(h.since) <= end && (!h.until || Date.parse(h.until) > end);
    const all = holds.data ?? [];
    const taken = all.filter((h) => h.userId === userId && seasonOf.get(h.tournamentId) === season.id);
    const others = all.find((h) => h.userId !== userId && atEnd(h));
    const entered = (tournaments.data ?? []).filter(
      (t) => t.seasonId === season.id && t.status === 'finished' && t.format !== 'challenge' && t.entries.some((e) => e.userId === userId),
    );
    const inFinal = (t: (typeof entered)[number]) => {
      const final = tournamentStory(t, played, userId).final?.series;
      return !!final && (final.player1Id === userId || final.player2Id === userId);
    };
    return {
      league: data.core.league.name,
      season: { id: season.id, name: season.name, ended: !season.current },
      champion: championId === userId,
      name: member.name,
      story,
      table: table.map((r) => ({ ...r, name: nameOf(r.userId), champion: r.userId === championId })),
      heroName: (id) => heroNames.get(id) ?? 'Unknown',
      nameOf,
      posterHero: story.best?.characterId ?? faceOf(data, played, userId)?.id ?? null,
      taken: [...new Map(taken.map((h) => [h.titleId, { title: h.title, kept: atEnd(h) }])).values()],
      held: all.filter((h) => h.userId === userId && atEnd(h)).map((h) => h.title),
      target: others ? { title: others.title, by: nameOf(others.userId) } : null,
      tournaments: {
        played: entered.length,
        won: entered.filter((t) => t.championUserId === userId).map((t) => t.title),
        finals: entered.filter(inFinal).length,
      },
    };
  }, [boot.data, matches, holds.data, tournaments.data, settled, seasonId, userId]);

  return { view, loading: !view && !seasonFailed && (boot.isPending || (!!boot.data && !matches) || !settled), failed: boot.isError || seasonFailed };
}

/** A hero as ink dots (signed-in users only); null while loading, or when the hero has no portrait. */
export function useInk(heroId: number | null): { grid: InkGrid | null; settled: boolean } {
  const api = useApi();
  const print = useQuery({
    // 2: with colours (2026-12-17).
    queryKey: ['mlbb', 'print', heroId, 2],
    enabled: heroId !== null,
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const { data, response } = await api.GET('/v1/mlbb/portraits/{heroId}/print', { params: { path: { heroId: heroId! }, query: { v: 2 } } });
      if (response.status === 404) return null;
      if (!data) throw new Error('Could not load the print');
      return data;
    },
  });
  // Decoded once per response, not per hook: every print of this hero shares one grid object, which is
  // also what halftone()'s cache knows it by.
  const grid = useMemo<InkGrid | null>(() => {
    const data = print.data;
    if (!data) return null;
    let made = decodedInk.get(data);
    if (!made) {
      made = {
        size: data.size,
        ink: Uint8Array.from(atob(data.ink), (c) => c.charCodeAt(0)),
        color: data.color ? Uint8Array.from(atob(data.color), (c) => c.charCodeAt(0)) : undefined,
        colorSize: data.colorSize,
      };
      decodedInk.set(data, made);
    }
    return made;
  }, [print.data]);
  return { grid, settled: heroId === null || !print.isPending };
}

/** Ink grids by the response they came from (useInk). */
const decodedInk = new WeakMap<object, InkGrid>();
