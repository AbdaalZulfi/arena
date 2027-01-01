import type { components } from '@arena/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiMessage } from '@/src/core/apiError';

import { usePollWhenStreamDown } from '@/src/core/league/streamStatus';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useWhileHere } from '@/src/core/session/useWhileHere';

export type Card = components['schemas']['CardDto'];
export type MyCard = components['schemas']['MyCardDto'];

/** The league's deck (PLAN.md 3.9): every card, never who holds it. */
export function useCards(leagueId: number | null) {
  const api = useApi();
  return useQuery({
    // The deck's shape: a deck cached in an older shape is never read. v2: each card says how it's played
    // (play); v3: an answer says whether it stops the card (stops), a card with options lists them (options);
    // v4: whether somebody holds it (taken); v5: a card has no rarity of its own, a copy of it has.
    queryKey: ['cards', 'v5', leagueId],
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

export type Pack = components['schemas']['PackDto'];

/** Your packs (only yours), unopened first. Under the tournaments key: a tournament won brings one. */
export function usePacks(leagueId: number | null) {
  const api = useApi();
  const { me } = useSession();
  return useQuery({
    queryKey: ['tournaments', leagueId, 'packs', me?.id ?? null],
    enabled: leagueId !== null && !!me,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/me/leagues/{leagueId}/packs', { params: { path: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load your packs');
      return data;
    },
  });
}

/** Scratches a pack open: what was inside (won), and your cards and packs refresh. */
export function useOpenPack(leagueId: number | null) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (packId: number) => {
      const { data, error } = await api.POST('/v1/me/leagues/{leagueId}/packs/{packId}/open', { params: { path: { leagueId: leagueId!, packId } } });
      if (error || !data) throw new Error(apiMessage(error, "Couldn't open the pack."));
      return data;
    },
    onSettled: () => void client.invalidateQueries({ queryKey: ['tournaments', leagueId] }),
  });
}

export const KIND_ORDER = ['luck', 'rival', 'role', 'guard'] as const;

export type SeriesCards = components['schemas']['SeriesCardsDto'];
export type CardPlay = components['schemas']['CardPlayDto'];
export type PlayResult = components['schemas']['PlayResultDto'];

/** Your cards in a tournament game: ready or why not, what you played, a card played on you (only yours). */
export function useSeriesCards(leagueId: number | null, seriesId: number | null, enabled: boolean) {
  const api = useApi();
  const { me } = useSession();
  const poll = usePollWhenStreamDown(5_000);
  return useQuery({
    queryKey: ['tournaments', leagueId, 'series-cards', seriesId, me?.id ?? null],
    enabled: enabled && leagueId !== null && seriesId !== null && !!me,
    // The server says when your opponent opens or closes their cards, and when their app went away without
    // saying so. Only with the stream down is it looked at again while they're choosing.
    refetchInterval: (q) => (q.state.data?.opponentChoosing != null ? poll : false),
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


export type CardChoices = components['schemas']['ChoicesDto'];
export type CardChoice = components['schemas']['ChoiceDto'];

/**
 * A card used outside a game (its play.timing is outside): its question, what it can be used on, and
 * why you can't now (only yours). Under ['tournaments', leagueId] so any tournament change refreshes it.
 */
export function useCardChoices(leagueId: number | null, key: string | null) {
  const api = useApi();
  const { me } = useSession();
  return useQuery({
    queryKey: ['tournaments', leagueId, 'card-choices', key, me?.id ?? null],
    enabled: leagueId !== null && key !== null && !!me,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/me/leagues/{leagueId}/cards/{key}/choices', {
        params: { path: { leagueId: leagueId!, key: key! } },
      });
      if (error || !data) throw new Error('Could not load the choices');
      return data;
    },
  });
}

/** Playing a card, answering one, using one outside a game: each resolves to the result or throws its message. Everything refreshes after. */
export function useCardActions(leagueId: number | null) {
  const api = useApi();
  const client = useQueryClient();
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['tournaments', leagueId] });
    void client.invalidateQueries({ queryKey: ['mlbb', 'hand', leagueId] });
    void client.invalidateQueries({ queryKey: ['mlbb', 'picks', leagueId] });
  };
  const play = useMutation({
    mutationFn: async (v: { seriesId: number; key: string; role?: string | null; option?: string | null; heroId?: number | null }) => {
      // What a card declares (a role, a battle spell) goes with the play (owner 2026-12-30); a face-down
      // hero is pointed at once the card is through.
      const { data, error } = await api.POST('/v1/me/leagues/{leagueId}/series/{seriesId}/cards/{key}/play', {
        params: { path: { leagueId: leagueId!, seriesId: v.seriesId, key: v.key } },
        body: { position: null, role: v.role ?? null, heroId: v.heroId ?? null, option: v.option ?? null },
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
  const letGo = useMutation({
    mutationFn: async (v: { playId: number }) => {
      const { data, error } = await api.POST('/v1/me/leagues/{leagueId}/card-plays/{playId}/let-go', {
        params: { path: { leagueId: leagueId!, playId: v.playId } },
      });
      if (error || !data) throw new Error(apiMessage(error, "Couldn't let the card go."));
      return data;
    },
    onSettled: refresh,
  });
  const choose = useMutation({
    mutationFn: async (v: { playId: number; position?: number | null; role?: string | null; option?: string | null }) => {
      const { data, error } = await api.POST('/v1/me/leagues/{leagueId}/card-plays/{playId}/choose', {
        params: { path: { leagueId: leagueId!, playId: v.playId } },
        body: { position: v.position ?? null, role: v.role ?? null, heroId: null, option: v.option ?? null },
      });
      if (error || !data) throw new Error(apiMessage(error, "Couldn't choose."));
      return data;
    },
    onSettled: refresh,
  });
  const use = useMutation({
    mutationFn: async (v: { key: string; choiceId: number }) => {
      const { data, error } = await api.POST('/v1/me/leagues/{leagueId}/cards/{key}/use', {
        params: { path: { leagueId: leagueId!, key: v.key } },
        body: { choiceId: v.choiceId },
      });
      if (error || !data) throw new Error(apiMessage(error, "Couldn't use the card."));
      return data;
    },
    onSettled: refresh,
  });
  return {
    play: play.mutateAsync,
    respond: respond.mutateAsync,
    letGo: letGo.mutateAsync,
    choose: choose.mutateAsync,
    use: use.mutateAsync,
  };
}

/**
 * While your cards are open in a game, your opponent sees you're choosing a card (how many you hold, never
 * which), and anyone watching sees that you are (useWhileHere).
 */
export function useBrowsing(leagueId: number | null, seriesId: number | null, open: boolean) {
  const api = useApi();
  useWhileHere(open && leagueId !== null && seriesId !== null, (on) =>
    void api.PUT('/v1/me/leagues/{leagueId}/series/{seriesId}/cards/browsing', {
      params: { path: { leagueId: leagueId!, seriesId: seriesId! } },
      body: { open: on },
      // Still sent when the page is on its way out.
      keepalive: true,
    }).catch(() => undefined));
}

/**
 * A match as anyone watching it sees it (owner 2026-12-19): the game on, who's at it, who has their cards
 * open and the rules cards put on the game. Never a hand. Under the tournaments key, so everything that
 * changes it (someone arriving or leaving, cards opened, a card played, an app that went away and was
 * taken off by the server) refreshes it at once. Looked at every few seconds only while the stream is down.
 */
export function useWatch(leagueId: number | null, seriesId: number | null, enabled: boolean) {
  const api = useApi();
  const { me } = useSession();
  const poll = usePollWhenStreamDown(5_000);
  return useQuery({
    queryKey: ['tournaments', leagueId, 'watch', seriesId],
    enabled: enabled && leagueId !== null && seriesId !== null && !!me,
    refetchInterval: poll,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/me/leagues/{leagueId}/series/{seriesId}/watch', {
        params: { path: { leagueId: leagueId!, seriesId: seriesId! } },
      });
      if (error || !data) throw new Error('Could not load the match');
      return data;
    },
  });
}
