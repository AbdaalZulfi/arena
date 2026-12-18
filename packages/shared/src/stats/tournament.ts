import type { HeroPicks, StatsMatch } from "./types";

/** The parts of a tournament's match the recap reads (the API's SeriesDto fits). */
export interface StorySeries {
  id: number;
  stage: string;
  player1Id?: number | null;
  player2Id?: number | null;
  winnerId?: number | null;
  wins1: number;
  wins2: number;
  /** Wins a player started the match with (a Climb's top seed, a Shield). */
  headStart1?: number;
  headStart2?: number;
  matchIds: number[];
}

/** The parts of a tournament the recap reads (the API's TournamentDto fits). */
export interface StoryTournament {
  championUserId?: number | null;
  series: StorySeries[];
}

/** A match of the tournament, from the API (StatsMatch plus its id). */
export type StoryMatch = StatsMatch & { id: number };

/** One game, from one player's side. */
export interface StoryGame {
  matchId: number;
  matchNo: number;
  opponentId: number;
  won: boolean;
  hero: number | null;
  theirHero: number | null;
  kills: number;
  theirKills: number;
}

/** One of the player's matches: who against, won or lost, and the score (head starts counted). */
export interface RoadStep {
  seriesId: number;
  stage: string;
  opponentId: number;
  won: boolean;
  wins: number;
  losses: number;
}

/** One player's tournament, the way the tournament recap tells it. */
export interface TournamentStory {
  /** The tournament's last match: the one its champion won it in (null for a table, like a round robin). */
  final: { series: StorySeries; games: StoryMatch[] } | null;
  /** Their matches, in the order they were played. */
  road: RoadStep[];
  /** The hero with the most wins (1+). Ties: fewer games, then the lower id. */
  carry: HeroPicks | null;
  /** The lost game they were closest to winning: the most kills against theirs, then the latest. */
  gotAway: StoryGame | null;
}

/** Stages a tournament is won in with one match (the Climb's last rung, a decider, a grand final, a Challenge). */
const FINALS = new Set(["climb", "decider", "grand", "challenge"]);

export function tournamentStory(t: StoryTournament, matches: readonly StoryMatch[], userId: number): TournamentStory {
  const byId = new Map(matches.map((m) => [m.id, m]));
  // In the order played: by id, since match numbers start again each season and a tournament can span a season's close.
  const gamesOf = (s: StorySeries) => s.matchIds.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])).sort((a, b) => a.id - b.id);
  const firstNo = (s: StorySeries) => gamesOf(s)[0]?.id ?? Infinity;
  const played = t.series.filter((s) => gamesOf(s).length > 0).sort((a, b) => firstNo(a) - firstNo(b));

  const champ = t.championUserId;
  const last = [...played].reverse().find((s) => FINALS.has(s.stage) && champ != null && s.winnerId === champ);
  const final = last ? { series: last, games: gamesOf(last) } : null;

  const mine = played.filter((s) => s.player1Id === userId || s.player2Id === userId);
  const road: RoadStep[] = mine.map((s) => {
    const first = s.player1Id === userId;
    return {
      seriesId: s.id,
      stage: s.stage,
      opponentId: (first ? s.player2Id : s.player1Id)!,
      won: s.winnerId === userId,
      wins: first ? s.wins1 : s.wins2,
      losses: first ? s.wins2 : s.wins1,
    };
  });

  const games: StoryGame[] = mine.flatMap(gamesOf).map((m) => {
    const first = m.player1Id === userId;
    return {
      matchId: m.id,
      matchNo: m.matchNo,
      opponentId: first ? m.player2Id : m.player1Id,
      won: m.winnerId === userId,
      hero: first ? m.character1Id : m.character2Id,
      theirHero: first ? m.character2Id : m.character1Id,
      kills: first ? m.score1 : m.score2,
      theirKills: first ? m.score2 : m.score1,
    };
  });

  const heroes = new Map<number, HeroPicks>();
  for (const g of games) {
    if (g.hero === null) continue;
    const h = heroes.get(g.hero) ?? { characterId: g.hero, picks: 0, wins: 0 };
    heroes.set(g.hero, { ...h, picks: h.picks + 1, wins: h.wins + (g.won ? 1 : 0) });
  }
  const carry = [...heroes.values()].filter((h) => h.wins > 0).sort((a, b) => b.wins - a.wins || a.picks - b.picks || a.characterId - b.characterId)[0] ?? null;

  const gap = (g: StoryGame) => g.kills - g.theirKills;
  const gotAway = games.filter((g) => !g.won).sort((a, b) => gap(b) - gap(a) || b.matchId - a.matchId)[0] ?? null;

  return { final, road, carry, gotAway };
}
