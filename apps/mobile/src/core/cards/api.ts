import type { components } from '@arena/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiMessage } from '@/src/core/apiError';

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

export type SeriesCards = components['schemas']['SeriesCardsDto'];
export type CardPlay = components['schemas']['CardPlayDto'];
export type PlayResult = components['schemas']['PlayResultDto'];

/** Your cards in a tournament game: ready or why not, what you played, a card played on you (only yours). */
export function useSeriesCards(leagueId: number | null, seriesId: number | null, enabled: boolean) {
  const api = useApi();
  const { me } = useSession();
  return useQuery({
    queryKey: ['tournaments', leagueId, 'series-cards', seriesId, me?.id ?? null],
    enabled: enabled && leagueId !== null && seriesId !== null && !!me,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/me/leagues/{leagueId}/series/{seriesId}/cards', {
        params: { path: { leagueId: leagueId!, seriesId: seriesId! } },
      });
      if (error || !data) throw new Error('Could not load your cards');
      return data;
    },
  });
}

/** Every card played in a tournament (public): the feed. */
export function useCardFeed(leagueId: number | null, tournamentId: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['tournaments', leagueId, 'card-feed', tournamentId],
    enabled: leagueId !== null && tournamentId !== null,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/leagues/{leagueId}/tournaments/{tournamentId}/card-plays', {
        params: { path: { leagueId: leagueId!, tournamentId: tournamentId! } },
      });
      if (error || !data) throw new Error('Could not load the cards played');
      return data;
    },
  });
}


export type ChallengeOptions = components['schemas']['ChallengeOptionsDto'];

/**
 * Who you could challenge and your rematches, or why not (only yours). Under ['tournaments', leagueId]
 * so any tournament change refreshes it.
 */
export function useChallengeOptions(leagueId: number | null, enabled = true) {
  const api = useApi();
  const { me } = useSession();
  return useQuery({
    queryKey: ['tournaments', leagueId, 'challenges', me?.id ?? null],
    enabled: enabled && leagueId !== null && !!me,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/me/leagues/{leagueId}/challenges', { params: { path: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load your challenges');
      return data;
    },
  });
}

/** Playing a card, answering one, Recharge, Challenge, a rematch: each resolves to the result or throws its message. Everything refreshes after. */
export function useCardActions(leagueId: number | null) {
  const api = useApi();
  const client = useQueryClient();
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['tournaments', leagueId] });
    void client.invalidateQueries({ queryKey: ['mlbb', 'hand', leagueId] });
    void client.invalidateQueries({ queryKey: ['mlbb', 'picks', leagueId] });
  };
  const play = useMutation({
    mutationFn: async (v: { seriesId: number; key: string; position?: number | null; role?: string | null }) => {
      const { data, error } = await api.POST('/v1/me/leagues/{leagueId}/series/{seriesId}/cards/{key}/play', {
        params: { path: { leagueId: leagueId!, seriesId: v.seriesId, key: v.key } },
        body: { position: v.position ?? null, role: v.role ?? null, heroId: null },
      });
      if (error || !data) throw new Error(apiMessage(error, "Couldn't play the card."));
      return data;
    },
    onSettled: refresh,
  });
  const respond = useMutation({
    mutationFn: async (v: { playId: number; key: string }) => {
      const { data, error } = await api.POST('/v1/me/leagues/{leagueId}/card-plays/{playId}/respond', {
        params: { path: { leagueId: leagueId!, playId: v.playId } },
        body: { key: v.key },
      });
      if (error || !data) throw new Error(apiMessage(error, "Couldn't answer the card."));
      return data;
    },
    onSettled: refresh,
  });
  const recharge = useMutation({
    mutationFn: async (cardId: number) => {
      const { data, error } = await api.POST('/v1/me/leagues/{leagueId}/cards/recharge', {
        params: { path: { leagueId: leagueId! } },
        body: { cardId },
      });
      if (error || !data) throw new Error(apiMessage(error, "Couldn't recharge it."));
      return data;
    },
    onSettled: refresh,
  });
  const challenge = useMutation({
    mutationFn: async (titleId: number) => {
      const { data, error } = await api.POST('/v1/me/leagues/{leagueId}/challenges', {
        params: { path: { leagueId: leagueId! } },
        body: { titleId },
      });
      if (error || !data) throw new Error(apiMessage(error, "Couldn't start the challenge."));
      return data;
    },
    onSettled: refresh,
  });
  const rematch = useMutation({
    mutationFn: async (rematchId: number) => {
      const { data, error } = await api.POST('/v1/me/leagues/{leagueId}/rematches/{rematchId}', {
        params: { path: { leagueId: leagueId!, rematchId } },
      });
      if (error || !data) throw new Error(apiMessage(error, "Couldn't call the rematch."));
      return data;
    },
    onSettled: refresh,
  });
  return {
    play: play.mutateAsync,
    respond: respond.mutateAsync,
    recharge: recharge.mutateAsync,
    challenge: challenge.mutateAsync,
    rematch: rematch.mutateAsync,
  };
}
