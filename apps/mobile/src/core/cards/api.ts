import type { components } from '@arena/shared';
import { useQuery } from '@tanstack/react-query';

import { useApi, useSession } from '@/src/core/session/SessionProvider';

export type Card = components['schemas']['CardDto'];
export type MyCard = components['schemas']['MyCardDto'];

/** The league's deck (PLAN.md 3.9): every card, never who holds it. */
export function useCards(leagueId: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['cards', leagueId],
    enabled: leagueId !== null,
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/leagues/{leagueId}/cards', { params: { path: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load the cards');
      return data;
    },
  });
}

/** Your own cards in the league: only ever yours. Under the tournaments key, so a win refreshes it. */
export function useMyCards(leagueId: number | null) {
  const api = useApi();
  const { me } = useSession();
  return useQuery({
    queryKey: ['tournaments', leagueId, 'my-cards', me?.id ?? null],
    enabled: leagueId !== null && !!me,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/me/cards', { params: { query: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load your cards');
      return data;
    },
  });
}

/** How often a card nobody holds is on the line (PLAN.md 3.9). */
export function oneIn(card: Pick<Card, 'key' | 'rarity'>): number {
  if (card.key === 'challenge') return 10;
  return card.rarity === 'common' ? 2 : card.rarity === 'rare' ? 3 : card.rarity === 'epic' ? 4 : 6;
}

export const KIND_ORDER = ['luck', 'rival', 'role', 'guard'] as const;
