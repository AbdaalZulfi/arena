import { guideDifferences, readHero, type GuideAnswer, type GuideDifference, type GuideHero, type GuidePair, type GuideSpell, type GuideThing } from '@arena/shared';
import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';

export type Hero = MlbbBootstrap['heroes'][number];
export type Role = MlbbBootstrap['roles'][number];

/** Heroes the game says a hero does well against (STRONG) or is countered by (WEAK), with its one sentence why. */
export interface GuideRelation {
  kind: 'STRONG' | 'WEAK';
  text: string;
  heroIds: number[];
}

/** A matchup from the game's ranked numbers: the other hero and how far the win rate moves, as a fraction. */
export interface GuideCounter {
  kind: 'COUNTERED_BY' | 'STRONG';
  heroId: number;
  edge: number;
}

/** A hero as the league knows it (name, roles, pictures) with its skills read for the guide. */
export interface GuideEntry {
  hero: Hero;
  guide: GuideHero;
  /** In the game's own words; empty until the hero sync has brought them. */
  relations: GuideRelation[];
  /** The hero's ranked win rate over the last week, as a fraction; null until the server has fetched it. */
  winRate: number | null;
  /** Who does best against the hero, and who it does best against, best first; empty until fetched. */
  counters: GuideCounter[];
}

export interface Guide {
  /** Heroes that have skills, by name. */
  entries: GuideEntry[];
  entry: (heroId: number) => GuideEntry | undefined;
  things: GuideThing[];
  thing: (key: string) => GuideThing | undefined;
  pairs: GuidePair[];
  /** Which item answers which fact about an enemy, in the catalogue's order. */
  answers: GuideAnswer[];
  /** The battle spells in the game's words; empty until the server has fetched them. */
  spells: GuideSpell[];
  /** Numbers of ours that the game states differently: for an admin to check in the shop. */
  differences: GuideDifference[];
  /** Whether any of the game's own words are shown, and so the credit their source asks for. */
  credited: boolean;
  roles: Role[];
  artStyle: string | undefined;
}

/**
 * The guide's data (PLAN.md 8.9): the heroes' skills as the sync stored them and our catalogue of items,
 * emblems and talents (with which item answers which kind of enemy), in one request kept for five minutes. For signed-in users: the skill texts are the game's.
 */
export function useGuide(leagueId: number) {
  const api = useApi();
  const { me } = useSession();
  const boot = useMlbbBootstrap(leagueId);
  const query = useQuery({
    queryKey: ['mlbb', 'guide'],
    enabled: !!me,
    // As long as the server lets it be kept: skill pictures arrive a few minutes after a first sync.
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/mlbb/guide');
      if (error || !data) throw new Error('Could not load the guide');
      return data;
    },
  });
  const guide = useMemo<Guide | null>(() => {
    if (!boot.data || !query.data) return null;
    const heroes = new Map(boot.data.heroes.map((h) => [h.id, h]));
    const entries: GuideEntry[] = [];
    for (const g of query.data.heroes) {
      const hero = heroes.get(g.heroId);
      if (!hero || !hero.active || g.skills.length === 0) continue;
      entries.push({
        hero,
        guide: readHero({ heroId: hero.id, name: hero.name, role: hero.primaryRole, skills: g.skills, specialities: g.specialities ?? [], durability: g.durability ?? null }),
        relations: g.relations ?? [],
        winRate: g.winRate ?? null,
        counters: g.counters ?? [],
      });
    }
    entries.sort((a, b) => a.hero.name.localeCompare(b.hero.name));
    const byId = new Map(entries.map((e) => [e.hero.id, e]));
    const things: GuideThing[] = query.data.things;
    const byKey = new Map(things.map((t) => [t.key, t]));
    return {
      entries,
      entry: (id) => byId.get(id),
      things,
      thing: (key) => byKey.get(key),
      pairs: query.data.pairs,
      // A guide kept from before the answers existed (or a server one deploy behind) has none: the page then leaves that row out.
      answers: query.data.answers ?? [],
      // The same goes for the game's own words, which arrive with a later sync.
      spells: query.data.spells ?? [],
      differences: guideDifferences(things),
      credited: (query.data.spells ?? []).length > 0 || things.some((t) => !!t.game),
      roles: boot.data.roles,
      artStyle: boot.data.artStyle,
    };
  }, [boot.data, query.data]);
  return {
    guide,
    signedOut: !me,
    loading: !!me && (boot.isPending || query.isPending),
    failed: boot.isError || query.isError,
    retry: () => {
      void boot.refetch();
      void query.refetch();
    },
  };
}

const GuideContext = createContext<Guide | null>(null);

export function GuideProvider({ guide, children }: { guide: Guide; children: ReactNode }) {
  return <GuideContext.Provider value={guide}>{children}</GuideContext.Provider>;
}

export function useGuideData(): Guide {
  const guide = useContext(GuideContext);
  if (!guide) throw new Error('The guide is not loaded');
  return guide;
}
