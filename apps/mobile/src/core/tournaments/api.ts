import { ordinal } from '@arena/shared';
import type { components } from '@arena/shared';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { apiMessage } from '@/src/core/apiError';
import { usePollWhenStreamDown } from '@/src/core/league/streamStatus';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useWhileHere } from '@/src/core/session/useWhileHere';

export type Tournament = components['schemas']['TournamentDto'];
/** What comes next: a title fight says which title comes back and who defends it. */
export type NextTournament = components['schemas']['NextTournamentDto'];
export type TitleHold = components['schemas']['TitleHoldDto'];
export type LiveSeries = components['schemas']['LiveSeriesDto'];
export type TournamentAction = 'join' | 'leave' | 'start' | 'restart' | 'cancel';

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' });

/** "Fri 2 Jan, 20:00". */
export function when(iso: string): string {
  const d = new Date(iso);
  return `${dateFormat.format(d)}, ${timeFormat.format(d)}`;
}

/** "Dec 2026". */
export function month(iso: string): string {
  return monthFormat.format(new Date(iso));
}

export function isOpen(t: Tournament): boolean {
  return t.status === 'announced' || t.status === 'live';
}

/**
 * Players can still join or leave: it's announced and hasn't started (user decision 2026-12-17: no entry
 * deadline, the admin starts it). An older tournament with a join-by time closes at it.
 */
export function entriesOpen(t: Tournament, now: number = Date.now()): boolean {
  return t.status === 'announced' && (t.joinBy == null || now <= new Date(t.joinBy).getTime());
}

/** A league's latest 50 tournaments, newest first (PLAN.md 3.9); every older one is in usePastTournaments. Live updates refresh it (the key holds the league id). */
export function useTournaments(leagueId: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['tournaments', leagueId],
    enabled: leagueId !== null,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/leagues/{leagueId}/tournaments', { params: { path: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load the tournaments');
      return data;
    },
  });
}

const PAST_PAGE = 20;

/** Every finished or cancelled tournament, the latest to end first, a page at a time as the page is scrolled (owner 2027-01-02). */
export function usePastTournaments(leagueId: number | null) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: ['tournaments', leagueId, 'past'],
    enabled: leagueId !== null,
    initialPageParam: undefined as number | undefined,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await api.GET('/v1/leagues/{leagueId}/tournaments/past', {
        params: { path: { leagueId: leagueId! }, query: { before: pageParam, limit: PAST_PAGE } },
      });
      if (error || !data) throw new Error('Could not load the past tournaments');
      return data;
    },
    getNextPageParam: (page) => page.next ?? undefined,
  });
}

/**
 * The matches with a player at them right now (owner 2026-12-19: everyone sees where a match is being
 * played, and can watch it). Signed in only. Under the tournaments key, so an arrival or a leaving
 * refreshes it, and so does the server taking off an app that just went away. Looked at again by itself
 * only while the stream is down.
 */
export function useMatchesOn(leagueId: number | null) {
  const api = useApi();
  const { me } = useSession();
  const poll = usePollWhenStreamDown(15_000);
  return useQuery({
    queryKey: ['tournaments', leagueId, 'on'],
    enabled: leagueId !== null && !!me,
    refetchInterval: (q) => ((q.state.data?.length ?? 0) > 0 ? poll : false),
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/me/leagues/{leagueId}/series/live', { params: { path: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load the matches being played');
      return data;
    },
  });
}

/** You have one of your matches open: everyone sees it's being played (useWhileHere). */
export function useAtMatch(leagueId: number, seriesId: number | null, here: boolean) {
  const api = useApi();
  useWhileHere(here && seriesId !== null, (on) =>
    void api.PUT('/v1/me/leagues/{leagueId}/series/{seriesId}/presence', {
      params: { path: { leagueId, seriesId: seriesId! } },
      body: { here: on },
      // Still sent when the page is on its way out.
      keepalive: true,
    }).catch(() => undefined));
}

/** One tournament, however old (the list only has the latest). Under the tournaments key, so live updates refresh it. */
export function useTournament(leagueId: number | null, id: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['tournaments', leagueId, 'one', id],
    enabled: leagueId !== null && id !== null,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/leagues/{leagueId}/tournaments/{id}', { params: { path: { leagueId: leagueId!, id: id! } } });
      if (error || !data) throw new Error('Could not load the tournament');
      return data;
    },
  });
}

/** Every finished tournament you played, however old (your recaps). Under the tournaments key. */
export function usePlayedTournaments(leagueId: number | null) {
  const api = useApi();
  const { me } = useSession();
  return useQuery({
    queryKey: ['tournaments', leagueId, 'played', me?.id ?? null],
    enabled: leagueId !== null && !!me,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/me/leagues/{leagueId}/tournaments/played', { params: { path: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load your tournaments');
      return data;
    },
  });
}

/**
 * Whether the next tournament will be a title fight or for a new title (PLAN.md 3.9: three new titles, then a title fight).
 * Under the tournaments key, so anything that refreshes the list refreshes this too.
 */
export function useNextTournament(leagueId: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['tournaments', leagueId, 'next'],
    enabled: leagueId !== null,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/leagues/{leagueId}/tournaments/next', { params: { path: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load what comes next');
      return data;
    },
  });
}

/** One muted line while no tournament is on: what the next one will be. */
export function nextUpLine(kind: string | undefined): string | null {
  return kind === 'fight' ? 'Next up: a title fight' : kind === 'new' ? 'Next up: a new title' : null;
}

/** Every hold of every title in the league, current holders first. */
export function useTitleHolds(leagueId: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['titles', leagueId],
    enabled: leagueId !== null,
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/leagues/{leagueId}/titles', { params: { path: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load the titles');
      return data;
    },
  });
}

/** Join, leave, start, start over or cancel; resolves to an error message, or null when it worked. */
export function useTournamentAction(leagueId: number) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    async (id: number, action: TournamentAction): Promise<string | null> => {
      const path = { params: { path: { leagueId, id } } };
      const result =
        action === 'join'
          ? await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/join', path)
          : action === 'leave'
            ? await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/leave', path)
            : action === 'start'
              ? await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/start', path)
              : action === 'restart'
                ? await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/restart', path)
                : await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/cancel', path);
      await queryClient.invalidateQueries({ queryKey: ['tournaments', leagueId] });
      return result.response.ok ? null : apiMessage(result.error, "Couldn't reach Arena. Try again.");
    },
    [api, leagueId, queryClient],
  );
}

/**
 * Lucky Lives: throws your dice and says how many lives they gave. The server draws them on this call, once;
 * asking again answers the same. Rejects when it couldn't be asked.
 */
export function useRollLives(leagueId: number) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    async (id: number, myId: number): Promise<number> => {
      const { data } = await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/roll', { params: { path: { leagueId, id } } });
      const lives = data?.entries.find((e) => e.userId === myId)?.lives;
      // Everyone's page follows, under the dice.
      void queryClient.invalidateQueries({ queryKey: ['tournaments', leagueId] });
      if (lives == null) throw new Error('Could not roll the lives');
      return lives;
    },
    [api, leagueId, queryClient],
  );
}

/** The Joust: calls your Charge on a match before you've seen your heroes; resolves to an error message, or null when it's called. */
export function useCharge(leagueId: number) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    async (id: number, seriesId: number): Promise<string | null> => {
      const r = await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/series/{seriesId}/charge', { params: { path: { leagueId, id, seriesId } } });
      await queryClient.invalidateQueries({ queryKey: ['tournaments', leagueId] });
      return r.response.ok ? null : apiMessage(r.error, "Couldn't reach Arena. Try again.");
    },
    [api, leagueId, queryClient],
  );
}

export type Series = Tournament['series'][number];

export const FORMAT_NAMES: Record<string, string> = { round_robin: 'The Joust', climb: 'The Climb', double_elim: 'Double elimination', lucky_lives: 'Lucky Lives', king_of_the_hill: 'King of the Hill', bounty: 'Bounty', challenge: 'Challenge' };

/** A series that can be played now: the tournament is live, both players are known and it isn't won. */
export function playable(t: Tournament, s: Series): boolean {
  return t.status === 'live' && s.player1Id != null && s.player2Id != null && s.winnerId == null;
}

/** The series to play next: the first playable one, or the first one with this player in it. */
export function nextSeries(t: Tournament, userId: number | null = null): Series | null {
  const open = t.series.filter((s) => playable(t, s));
  if (userId !== null) {
    const mine = open.find((s) => s.player1Id === userId || s.player2Id === userId);
    if (mine) return mine;
  }
  return open[0] ?? null;
}

export interface TableRow {
  userId: number;
  wins: number;
  losses: number;
  /** Points for and against (MLBB: kills). */
  scored: number;
  conceded: number;
}

/** A player's score minus the other's in a series. */
const marginOf = (s: Series, id: number) => (s.player1Id === id ? 1 : -1) * ((s.score1 ?? 0) - (s.score2 ?? 0)); // ?? 0: saved by an older version
const other = (s: Series, id: number) => (s.player1Id === id ? s.player2Id! : s.player1Id!);
const decidedIn = (t: Tournament, stages: string[]) =>
  t.series.filter((s) => stages.includes(s.stage) && s.winnerId != null && s.player1Id != null && s.player2Id != null);

/** The ladder's seeds, first to last, once the qualifier has settled them; null before that. */
function ladderSeeds(t: Tournament): number[] | null {
  const rungs = t.series.filter((s) => s.stage === 'climb');
  if (rungs.length === 0 || !t.series.some((s) => s.stage === 'qualifier')) return null;
  const seeds = [...[...rungs].reverse().map((s) => s.player2Id), rungs[0]!.player1Id];
  return seeds.every((id) => id != null) ? (seeds as number[]) : null;
}

/**
 * A stage's table in the server's order (Bracket.standings, PLAN.md 3.9): most wins, then wins against
 * the others on the same wins, then kills: the margin in the games between those still level, then over
 * the stage, then all kills, then who beat one of them last, which always separates two players. Once the
 * ladder is drawn, its seeds are the order.
 */
export function table(t: Tournament, stages: string[]): TableRow[] {
  const rows = new Map<number, TableRow>(t.entries.map((e) => [e.userId, { userId: e.userId, wins: 0, losses: 0, scored: 0, conceded: 0 }]));
  const decided = decidedIn(t, stages);
  for (const s of decided) {
    const loser = other(s, s.winnerId!);
    rows.get(s.winnerId!)!.wins += 1;
    rows.get(loser)!.losses += 1;
    const [one, two] = [rows.get(s.player1Id!)!, rows.get(s.player2Id!)!];
    const [score1, score2] = [s.score1 ?? 0, s.score2 ?? 0];
    one.scored += score1;
    one.conceded += score2;
    two.scored += score2;
    two.conceded += score1;
  }
  // The Joust: a game with a Charge on it also took a win from the loser.
  for (const s of stolenIn(t)) {
    if (!stages.includes(s.stage)) continue;
    rows.get(s.winnerId!)!.wins += 1;
    rows.get(other(s, s.winnerId!))!.wins -= 1;
  }
  const measure = measures(t, decided, rows);
  const order = new Map(t.entries.map((e, i) => [e.userId, i]));
  const seeds = stages.includes('qualifier') ? ladderSeeds(t) : null;
  // Seeds first, in their order; whoever missed the ladder after them.
  const seedOf = (id: number) => (!seeds ? 0 : seeds.includes(id) ? seeds.indexOf(id) : seeds.length);
  return [...rows.values()].sort((a, b) => {
    const [x, y] = [measure(a.userId), measure(b.userId)];
    return (
      seedOf(a.userId) - seedOf(b.userId) ||
      y.wins - x.wins || y.h2h - x.h2h || y.tied - x.tied || y.margin - x.margin || y.scored - x.scored || y.last - x.last ||
      order.get(a.userId)! - order.get(b.userId)!
    );
  });
}

/** The Joust's two stages: everyone against everyone, then the last round, where the Charges are. Old round robins only have the first. */
export const JOUST: string[] = ['round_robin', 'joust'];

const playedAt = (s: Series) => s.matchIds[s.matchIds.length - 1] ?? 0;

/**
 * The Joust: the games with a Charge on them that took a win from the loser (Bracket.wins on the server).
 * In the order they were played, since a loser who has none yet has nothing to take.
 */
export function stolenIn(t: Tournament): Series[] {
  if (t.format !== 'round_robin') return [];
  const wins = new Map(t.entries.map((e) => [e.userId, 0]));
  const out: Series[] = [];
  for (const s of decidedIn(t, JOUST).sort((a, b) => playedAt(a) - playedAt(b))) {
    const loser = other(s, s.winnerId!);
    wins.set(s.winnerId!, wins.get(s.winnerId!)! + 1);
    if (s.chargedBy == null || wins.get(loser) === 0) continue;
    wins.set(loser, wins.get(loser)! - 1);
    wins.set(s.winnerId!, wins.get(s.winnerId!)! + 1);
    out.push(s);
  }
  return out;
}

/** The Joust's last round: how many games it has in all (the last one is only made once the others are played). */
export function lastRoundGames(t: Tournament): number {
  const n = t.entries.length;
  const pairs = (n * (n - 1)) / 2;
  return n <= 4 ? pairs : pairs - t.series.filter((s) => s.stage === 'round_robin').length;
}

/** The Joust: this player can still call their Charge on this match: nobody has, they haven't seen their heroes, and they have it left. */
export function canCharge(t: Tournament, s: Series, userId: number | null): boolean {
  return userId !== null && s.stage === 'joust' && playable(t, s) && (s.player1Id === userId || s.player2Id === userId)
    && s.chargedBy == null && !s.seenBy.includes(userId) && !t.series.some((x) => x.chargedBy === userId);
}

/** What the order is decided on, per player, most important first (Bracket.Standing on the server). */
function measures(t: Tournament, decided: Series[], rows: Map<number, TableRow>) {
  const wins = (id: number) => rows.get(id)?.wins ?? 0;
  const h2h = new Map(
    t.entries.map(({ userId: id }) => [id, decided.filter((s) => s.winnerId === id && wins(other(s, id)) === wins(id)).length]),
  );
  const isLevel = (a: number, b: number) => wins(a) === wins(b) && h2h.get(a) === h2h.get(b);
  return (id: number) => {
    const among = decided.filter((s) => (s.player1Id === id || s.player2Id === id) && isLevel(id, other(s, id)));
    const row = rows.get(id)!;
    return {
      wins: row.wins,
      h2h: h2h.get(id)!,
      tied: among.reduce((sum, s) => sum + marginOf(s, id), 0),
      margin: row.scored - row.conceded,
      scored: row.scored,
      last: Math.max(0, ...among.filter((s) => s.winnerId === id).map((s) => s.matchIds[s.matchIds.length - 1] ?? 0)),
    };
  };
}

/** King of the Hill: wins as king that take the title, all of a player's added up (Bracket.HILL_WINS on the server). */
export const HILL_WINS = 3;

/** King of the Hill as its games leave it: who is king, the line (first is next up) and everyone's wins as king. */
export interface Hill {
  king: number;
  line: number[];
  wins: Map<number, number>;
}

/**
 * Who is king and who waits (Bracket.hill on the server); null until everyone has played everyone, which
 * decides the first king. In a game on the hill player 1 is the king. The winner has the hill, the loser
 * goes to the back of the line, and only a game won as king counts.
 */
export function hillOf(t: Tournament): Hill | null {
  const games = t.series.filter((s) => s.stage === 'hill' && s.player1Id != null && s.player2Id != null).sort((a, b) => a.round - b.round);
  if (games.length === 0) return null;
  // The order they came up in, then whoever hasn't yet, as the table has them.
  const [first, ...rest] = [...new Set([...games.flatMap((s) => [s.player1Id!, s.player2Id!]), ...table(t, ['qualifier']).map((r) => r.userId)])];
  let king = first!;
  let line = rest;
  const wins = new Map(t.entries.map((e) => [e.userId, 0]));
  for (const s of games) {
    if (s.winnerId == null) continue;
    king = s.winnerId;
    const loser = other(s, king);
    line = [...line.filter((id) => id !== king && id !== loser), loser];
    if (king === s.player1Id) wins.set(king, (wins.get(king) ?? 0) + 1);
  }
  return { king, line, wins };
}

/** The Climb's last step (Bracket.LAST_STEP on the server); a game won from it takes the title. */
export const LAST_STEP = 4;

/** The Climb: the most rounds it goes, after which the highest wins (Bracket.ladderRounds on the server). */
export const ladderRounds = (players: number): number => (players <= 2 ? 10 : players === 3 ? 6 : players === 4 ? 4 : players === 5 ? 3 : 2);

/** The Climb as its games leave it: the step everyone stands on, 0 being the ground; above LAST_STEP is the top. */
export interface Ladder {
  steps: Map<number, number>;
}

/**
 * Where everyone stands on the ladder (Bracket.ladder on the server); null for anything else, also for a
 * Climb played before 2027-01-02. Up a step for a win, two over somebody two or more steps above, and down
 * one for a loss, in the order the games were played (match ids only go up).
 */
export function ladderOf(t: Tournament): Ladder | null {
  if (!t.series.some((s) => s.stage === 'ladder')) return null;
  const steps = new Map(t.entries.map((e) => [e.userId, 0]));
  const when = (s: Series) => s.matchIds[s.matchIds.length - 1] ?? 0;
  for (const s of decidedIn(t, ['ladder']).sort((a, b) => when(a) - when(b))) {
    const loser = other(s, s.winnerId!);
    const from = steps.get(s.winnerId!) ?? 0;
    const theirs = steps.get(loser) ?? 0;
    steps.set(s.winnerId!, from + (theirs - from >= 2 ? 2 : 1));
    steps.set(loser, Math.max(0, theirs - 1));
  }
  return { steps };
}

/** Bounty: how many times everyone plays everyone (Bracket.bountyRounds on the server). Long enough for a price to climb again after a loss. */
export const bountyRounds = (players: number): number => (players <= 2 ? 9 : players === 3 ? 5 : players === 4 ? 3 : 2);

/** Bounty is played for gold: what everyone is worth at the start, and what each win in a row adds (Bracket.BOUNTY_START on the server). */
export const BOUNTY = 100;

/** Bounty as its games leave it: the gold you get for beating each player, and the gold everyone has. */
export interface Bounty {
  prices: Map<number, number>;
  gold: Map<number, number>;
}

/**
 * Bounty: everyone starts worth 100 gold. Beat somebody and you get what they are worth, they fall back to 100,
 * and you are worth 100 more. The same as Bracket.bounties on the server, which decides the title. Worked out from the games in the order they were played.
 */
export function bountyOf(t: Tournament): Bounty | null {
  if (t.format !== 'bounty') return null;
  const prices = new Map(t.entries.map((e) => [e.userId, BOUNTY]));
  const gold = new Map(t.entries.map((e) => [e.userId, 0]));
  for (const s of decidedIn(t, ['bounty', 'decider']).filter((x) => x.stage === 'bounty').sort((a, b) => playedAt(a) - playedAt(b))) {
    const loser = other(s, s.winnerId!);
    gold.set(s.winnerId!, (gold.get(s.winnerId!) ?? 0) + (prices.get(loser) ?? BOUNTY));
    prices.set(s.winnerId!, (prices.get(s.winnerId!) ?? BOUNTY) + BOUNTY);
    prices.set(loser, BOUNTY);
  }
  return { prices, gold };
}

/** "+3", "0", "−2". */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/**
 * What puts one player ahead of the next in the table (user decision 2026-12-16: you can always see why):
 * wins, else the first thing that separates them. level: they're on the same wins. Null before they've played.
 */
export function separation(t: Tournament, stages: string[], rows: TableRow[], i: number, nameOf: (id: number) => string, scoreLabel: string): { text: string; level: boolean } | null {
  const [a, b] = [rows[i], rows[i + 1]];
  if (!a || !b || a.wins + a.losses === 0 || b.wins + b.losses === 0) return null;
  if (a.wins !== b.wins) {
    const gap = a.wins - b.wins;
    return gap > 0 ? { text: `${gap} ${gap === 1 ? 'win' : 'wins'} behind`, level: false } : null;
  }
  const decided = decidedIn(t, stages);
  const measure = measures(t, decided, new Map(rows.map((r) => [r.userId, r])));
  const [x, y] = [measure(a.userId), measure(b.userId)];
  const met = decided.filter((s) => [s.player1Id, s.player2Id].includes(a.userId) && [s.player1Id, s.player2Id].includes(b.userId));
  const won = (id: number) => met.filter((s) => s.winnerId === id).length;
  const kills = (id: number) => met.reduce((sum, s) => sum + ((s.player1Id === id ? s.score1 : s.score2) ?? 0), 0);
  // With just these two level, their own meetings say it best; with more, each one's total among them.
  const two = rows.filter((r) => r.wins === a.wins).length === 2;
  const each = met.length > 0 ? `${won(a.userId)}–${won(b.userId)} against each other` : null;
  const because =
    x.h2h !== y.h2h ? (x.h2h > y.h2h ? (two ? each : `${x.h2h}–${y.h2h} in wins among them`) : null)
    : x.tied !== y.tied ? (x.tied > y.tied ? (two ? `${each}, ${scoreLabel} ${kills(a.userId)}–${kills(b.userId)}` : `${scoreLabel} ${signed(x.tied)} to ${signed(y.tied)} among them`) : null)
    : x.margin !== y.margin ? (x.margin > y.margin ? `${scoreLabel} ${signed(x.margin)} to ${signed(y.margin)} overall` : null)
    : x.scored !== y.scored ? (x.scored > y.scored ? `${x.scored} ${scoreLabel} to ${y.scored}` : null)
    : x.last > y.last ? `all square, ${nameOf(a.userId)} won last` : null;
  return because ? { text: because, level: true } : null;
}

/** A Challenge waiting for its second title: its holder is picking it. */
export const awaitsStake = (t: Tournament): boolean => t.format === 'challenge' && t.status === 'announced' && t.stake?.titleId == null;

/** What a tournament is called: its title; a Challenge is its two players (owner 2027-01-02: "person versus person"). */
export function headline(t: Tournament, nameOf: (id: number | null | undefined) => string): string {
  return t.format === 'challenge' && t.stake ? `${nameOf(t.stake.challengerId)} vs ${nameOf(t.defenderUserId)}` : t.title;
}

/** How the champion won: "Beat Rauf 3–1 in the final", "Won from step 4", "The last one in, 2 lives left", "3 wins as king", "Most wins, 5". */
export function wonBy(t: Tournament, nameOf: (id: number | null | undefined) => string): string {
  const champ = t.championUserId;
  const final = [...t.series].reverse().find((s) => ['climb', 'decider', 'grand'].includes(s.stage) && s.winnerId === champ);
  if (final) {
    const loser = final.player1Id === champ ? final.player2Id : final.player1Id;
    return `Beat ${nameOf(loser)} ${Math.max(final.wins1, final.wins2)}–${Math.min(final.wins1, final.wins2)} in the ${t.format === 'challenge' ? 'Challenge' : final.stage === 'decider' ? 'decider' : 'final'}`;
  }
  // Lucky Lives has no table: it goes to the last one in, or the most lives after the last round.
  if (t.format === 'lucky_lives') {
    const others = t.entries.some((e) => e.userId !== champ && (e.livesLeft ?? 0) > 0);
    const mine = t.entries.find((e) => e.userId === champ)?.livesLeft;
    if (others) return `Most lives, ${mine ?? 0} left`;
    return `The last one in${mine ? `, ${mine} ${mine === 1 ? 'life' : 'lives'} left` : ''}`;
  }
  const ladder = ladderOf(t);
  if (ladder && champ != null) {
    const step = ladder.steps.get(champ) ?? 0;
    return step > LAST_STEP ? `Won from step ${LAST_STEP}` : `Highest on the ladder, step ${step}`;
  }
  if (t.format === 'king_of_the_hill') return `${HILL_WINS} wins as king`;
  if (t.format === 'bounty') return `Most gold, ${bountyOf(t)?.gold.get(champ ?? 0) ?? 0}`;
  return t.format === 'round_robin' && champ != null ? `Most wins, ${table(t, JOUST).find((r) => r.userId === champ)?.wins ?? 0}` : 'Topped the table';
}

/** What that did to the title: "Defended it", "Took it from Rauf", "First to hold it". */
export function tookIt(t: Tournament, nameOf: (id: number | null | undefined) => string): string {
  return t.defenderUserId === t.championUserId ? 'Defended it' : t.defenderUserId ? `Took it from ${nameOf(t.defenderUserId)}` : 'First to hold it';
}

/** One side of a ladder match as things stand. */
export interface Place {
  label: string;
  /** The player, or the two who could still get here. */
  ids: number[];
  /** Where they come in from: "1st", or "1st now" while the qualifier is still on. */
  tag: string | null;
  /** It's settled that this player is in this match. */
  firm: boolean;
}

/**
 * Both sides of a ladder match, always as real players when it can say (user decision 2026-12-16): who's
 * in it; while the qualifier is on, whoever holds that place right now; for a rung's winner, the two who
 * could be. Only before the first result does it say "3rd place". It follows every result.
 */
export function ladderPlaces(t: Tournament, s: Series, nameOf: (id: number | null | undefined) => string): [Place, Place] {
  const rungs = t.series.filter((x) => x.stage === 'climb');
  const j = rungs.findIndex((x) => x.id === s.id);
  const seats = rungs.length + 1;
  const qualifier = t.series.some((x) => x.stage === 'qualifier');
  const standing = qualifier ? table(t, ['qualifier']) : [];
  const started = t.series.some((x) => x.stage === 'qualifier' && x.winnerId != null);
  const seat = (n: number, id: number | null | undefined): Place => {
    if (id != null) return { label: nameOf(id), ids: [id], tag: qualifier ? ordinal(n) : null, firm: true };
    const holder = started ? standing[n - 1] : undefined;
    return holder ? { label: nameOf(holder.userId), ids: [holder.userId], tag: `${ordinal(n)} now`, firm: false } : { label: `${ordinal(n)} place`, ids: [], tag: null, firm: false };
  };
  const upper = seat(seats - 1 - j, s.player2Id);
  if (j <= 0) return [seat(seats, s.player1Id), upper];
  if (s.player1Id != null) return [{ label: nameOf(s.player1Id), ids: [s.player1Id], tag: null, firm: true }, upper];
  // The rung below decides who climbs. From the second rung up, that's too many names for one line.
  const below = rungs[j - 1]!;
  const pair = j === 1 || below.player1Id != null ? ladderPlaces(t, below, nameOf) : null;
  const named = pair && (pair[0].firm || pair[0].tag !== null);
  return [{ label: named ? `${pair[0].label} or ${pair[1].label}` : `Rung ${j} winner`, ids: named ? [...pair[0].ids, ...pair[1].ids] : [], tag: null, firm: false }, upper];
}


/** Who plays in each slot, or who will: "3rd place", "Rung 1 winner" (matches TournamentEngine.progress). */
export function placeholders(t: Tournament, s: Series, nameOf: (id: number | null | undefined) => string): { a: string; b: string } {
  const named = (id: number | null | undefined, fallback: string) => (id != null ? nameOf(id) : fallback);
  if (s.stage !== 'climb') return { a: named(s.player1Id, 'To come'), b: named(s.player2Id, 'To come') };
  const rungs = t.series.filter((x) => x.stage === 'climb');
  const j = rungs.findIndex((x) => x.id === s.id);
  const k = rungs.length + 1; // seeds on the ladder
  return {
    a: named(s.player1Id, j === 0 ? `${ordinal(k)} place` : `Rung ${j} winner`),
    b: named(s.player2Id, `${ordinal(k - 1 - j)} place`),
  };
}

/** Where a series sits: "Round 2", "Qualifier round 1", "Rung 1", "The final", "Decider", "Last round", "Upper final", "Grand final", "Second place". */
export function seriesLabel(t: Tournament, s: Series): string {
  // A Challenge is its one match.
  if (t.format === 'challenge') return 'Challenge';
  if (s.stage === 'decider') return 'Decider';
  if (s.stage === 'joust') return 'Last round';
  // Lucky Lives, The Climb and Bounty: their rounds are numbered as they're played.
  if (s.stage === 'lives' || s.stage === 'ladder' || s.stage === 'bounty') return `Round ${s.round}`;
  // King of the Hill: everyone against everyone for the first king, then its games are numbered as they're played.
  if (s.stage === 'hill') return `Hill game ${t.series.filter((x) => x.stage === 'hill' && x.round <= s.round).length}`;
  if (t.format === 'king_of_the_hill') return 'First round';
  if (s.stage === 'grand') return 'Grand final';
  if (s.stage === 'upper' || s.stage === 'lower') {
    const side = t.series.filter((x) => x.stage === s.stage);
    const last = Math.max(...side.map((x) => x.round));
    if (s.round === last) return s.stage === 'upper' ? 'Upper final' : 'Lower final';
    if (s.stage === 'lower') return 'Lower round 1';
    const semis = side.filter((x) => x.round < last);
    return semis.length > 1 ? `Upper semi ${semis.findIndex((x) => x.id === s.id) + 1}` : 'Upper semi';
  }
  if (s.stage === 'climb') {
    const rungs = t.series.filter((x) => x.stage === 'climb');
    const n = rungs.findIndex((x) => x.id === s.id) + 1;
    return n === rungs.length ? 'The final' : `Rung ${n}`;
  }
  const rounds = [...new Set(t.series.filter((x) => x.stage === s.stage).map((x) => x.round))];
  const n = rounds.indexOf(s.round) + 1;
  return s.stage === 'qualifier' ? `Qualifier round ${n}` : s.stage === 'group' ? 'Group stage' : `Round ${n}`;
}

/** "Best of 3" for a match of more than one game (owner 2026-12-19: say it on the bracket); null for a single game. */
export function bestOf(s: Series): string | null {
  return s.winsNeeded > 1 ? `Best of ${s.winsNeeded * 2 - 1}` : null;
}

/**
 * Which game of a best-of series is on, and the score so far, for a match of more than one game (user
 * decision 2026-12-17: every game is its own round). null for a single game.
 */
export function gameOn(s: Series): { game: number; score: string } | null {
  if (s.winsNeeded <= 1) return null;
  const played = s.matchIds.length;
  return { game: s.headStart1 + s.headStart2 + played + 1, score: `${s.wins1}–${s.wins2}` };
}

/**
 * A Challenge waiting for its second title (owner 2026-12-18): its holder picks which of the challenger's
 * titles they play for. Resolves to an error message, or null when it's picked and the Challenge is on.
 */
export function usePickStake(leagueId: number) {
  const api = useApi();
  const client = useQueryClient();
  return useCallback(async (id: number, titleId: number): Promise<string | null> => {
    const result = await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/stake', { params: { path: { leagueId, id } }, body: { titleId } });
    await client.invalidateQueries({ queryKey: ['tournaments', leagueId] });
    return result.response.ok ? null : apiMessage(result.error, "Couldn't reach Arena. Try again.");
  }, [api, client, leagueId]);
}
