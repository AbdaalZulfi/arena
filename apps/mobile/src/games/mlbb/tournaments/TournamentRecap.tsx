import { tournamentStory, type StoryMatch } from '@arena/shared';
import { useMemo } from 'react';

import { useCardFeed } from '@/src/core/cards/api';
import { HILL_WINS, ladderOf, useTournament, wonBy, type Tournament } from '@/src/core/tournaments/api';
import { asStats } from '@/src/games/mlbb/asStats';
import { useMlbbBootstrap, useSeasonMatches } from '@/src/games/mlbb/api';
import type { Item, Page } from '@/src/games/mlbb/season/pages';
import { PosterWithShare, type Poster } from '@/src/games/mlbb/season/SeasonPoster';
import { StoryPlayer } from '@/src/games/mlbb/season/StoryPlayer';
import { INK } from '@/src/ui/press/press';

interface Props {
  leagueId: number;
  tournamentId: number;
  userId: number;
  onClose: () => void;
}

/** A card played in the tournament, as the recap tells it. */
interface Played {
  userId: number;
  name: string;
  state: string;
}

/** Everything the tournament recap says, for one of its players. */
export interface TournamentView {
  tournament: Tournament;
  /** Its matches (among others): its own season's, and the current one's. */
  matches: StoryMatch[];
  nameOf: (userId: number | null | undefined) => string;
  heroName: (id: number) => string;
  /** Cards played in it, oldest first. */
  cards: Played[];
}

const { paper, gold, red, faint } = INK;
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const line = (text: string, ink: string = paper, rest: { bar?: boolean; maxHeight?: number; count?: boolean } = {}): Item => ({ kind: 'line', text, ink, ...rest });
const say = (text: string): Item => ({ kind: 'say', text });

/**
 * The tournament recap (phase 6): how it ended, the final game by game, your road, the hero that carried
 * you, the game that got away and the cards played, in the season recap's story. Opens once for its
 * players when it finishes; the Recap row on a finished tournament opens it again.
 */
export function TournamentRecap({ leagueId, tournamentId, userId, onClose }: Props) {
  const { view, loading } = useTournamentRecap(leagueId, tournamentId);
  const pages = useMemo<Page[] | null>(() => (view ? tournamentPages(view, userId) : null), [view, userId]);
  const poster = useMemo<Poster | null>(() => (view ? tournamentPoster(view, userId) : null), [view, userId]);
  return (
    <StoryPlayer pages={pages} loading={loading} failed="Couldn't load the tournament." onClose={onClose}
      poster={(maxHeight) => poster && <PosterWithShare poster={poster} maxHeight={maxHeight} />} />
  );
}

function useTournamentRecap(leagueId: number, tournamentId: number) {
  const boot = useMlbbBootstrap(leagueId);
  const one = useTournament(leagueId, tournamentId);
  const t = one.data ?? null;
  // A tournament counts in its own season, or the current one when its season closed halfway through it.
  const season = useSeasonMatches(leagueId, boot.data, t?.seasonId ?? null);
  const feed = useCardFeed(leagueId, tournamentId);

  const view = useMemo<TournamentView | null>(() => {
    const data = boot.data;
    if (!data || !t || t.status !== 'finished' || !season.matches || feed.isPending) return null;
    const pool = new Map([...asStats(season.matches), ...asStats(data.matches)].map((m) => [m.id, m]));
    const heroNames = new Map(data.heroes.map((h) => [h.id, h.name]));
    const nameOf = (id: number | null | undefined) => data.core.members.find((m) => m.userId === id)?.name ?? 'A player';
    return {
      tournament: t,
      matches: [...pool.values()],
      nameOf,
      heroName: (id) => heroNames.get(id) ?? 'Unknown',
      cards: [...(feed.data ?? [])].reverse().map((p) => ({ userId: p.userId, name: p.name, state: p.state })),
    };
  }, [boot.data, t, season.matches, feed.isPending, feed.data]);

  return {
    view,
    loading: !view && (boot.isPending || one.isPending || season.loading || feed.isPending) && !boot.isError && !one.isError && !season.failed,
  };
}

/** The pages, from one player's side; a page with nothing to say is left out. */
export function tournamentPages(view: TournamentView, userId: number): Page[] {
  const { tournament: t, nameOf, heroName, cards } = view;
  const { final, road, carry, gotAway } = tournamentStory(t, view.matches, userId);
  const champ = t.championUserId ?? null;
  const mine = champ === userId;
  const pages: Page[] = [];

  // How it ended.
  const loserOf = (s: { player1Id?: number | null; player2Id?: number | null }) => (s.player1Id === champ ? s.player2Id : s.player1Id);
  const score = final ? `${Math.max(final.series.wins1, final.series.wins2)}–${Math.min(final.series.wins1, final.series.wins2)}` : '';
  const how = t.defenderUserId && t.defenderUserId === champ ? 'Defended it' : t.defenderUserId ? `Took it from ${nameOf(t.defenderUserId)}` : 'First to hold it';
  const last = road[road.length - 1];
  pages.push({
    key: 'over',
    burst: mine,
    items: [
      line(t.title, paper, { maxHeight: 96 }),
      { kind: 'gap', height: 16 },
      line(`♛ ${nameOf(champ)}`, gold, { bar: true, maxHeight: 90 }),
      line(how),
      ...(final ? [line(`${score} in the final against ${nameOf(loserOf(final.series))}`, faint)] : t.format === 'king_of_the_hill' ? [line(`${HILL_WINS} wins as king`, faint)] : ladderOf(t) || t.format === 'bounty' ? [line(wonBy(t, nameOf), faint)] : []),
      // On the hill, the ladder and in Bounty nobody is put out: losing there only sends you back.
      say(mine ? "It's yours. Until somebody beats you for it." : last && !last.won && last.stage !== 'hill' && last.stage !== 'ladder' && last.stage !== 'bounty' ? `${nameOf(last.opponentId)} put you out.` : 'Not this time.'),
    ],
  });
  if (road.length === 0) return pages;

  // The final, game by game (a final of one game is told on the page before).
  if (final && final.games.length > 1) {
    const s = final.series;
    const head1 = s.headStart1 ?? 0;
    const head2 = s.headStart2 ?? 0;
    const head = head1 + head2;
    const hero = (m: (typeof final.games)[number], who: number | null | undefined) => {
      const id = m.player1Id === who ? m.character1Id : m.character2Id;
      return id === null ? 'a hero' : heroName(id);
    };
    const dropped = final.games.filter((m) => m.winnerId !== champ).length;
    const ahead = head1 !== head2 ? `${nameOf(head1 > head2 ? s.player1Id : s.player2Id)} started ${Math.max(head1, head2)}–${Math.min(head1, head2)} up` : null;
    pages.push({
      key: 'final',
      items: [
        line('The final', paper, { bar: true }),
        line(`${nameOf(champ)} ${score} ${nameOf(loserOf(s))}`, paper, { maxHeight: 70, count: true }),
        { kind: 'gap', height: 10 },
        ...(ahead ? [line(ahead, faint, { maxHeight: 34 })] : []),
        ...final.games.map((m, i) => line(`${head + i + 1}. ${nameOf(m.winnerId)} on ${hero(m, m.winnerId)}`, m.winnerId === champ ? gold : faint, { maxHeight: 40 })),
        say(dropped === 0 ? 'Not one game dropped.' : final.games.length >= 3 ? 'It went the distance.' : 'Hard fought.'),
      ],
    });
  }

  // Your road.
  const yourFinal = !!final && road.some((r) => r.seriesId === final.series.id);
  if (road.length > 1 || !yourFinal) {
    // A table played before a knockout (the Climb's qualifier, a group stage) is one line; The Joust lists its matches.
    // King of the Hill is three: the first round, as king and as the one taking them on. The Climb and Bounty are one for each opponent.
    const TABLES = new Set(['qualifier', 'group', 'round_robin', 'joust', 'hill', 'ladder', 'bounty']);
    const hillGames = t.format === 'king_of_the_hill';
    const knockout = hillGames || !!ladderOf(t) || t.format === 'bounty' || road.some((r) => !TABLES.has(r.stage));
    const steps: { text: string; won: boolean }[] = [];
    const tables = new Map<string, { wins: number; losses: number; at: number }>();
    for (const r of road) {
      if (knockout && TABLES.has(r.stage)) {
        const asKing = t.series.find((s) => s.id === r.seriesId)?.player1Id === userId;
        const name = r.stage === 'ladder' || r.stage === 'bounty' ? `Against ${nameOf(r.opponentId)}` : r.stage === 'hill' ? (asKing ? 'As king' : 'As challenger') : r.stage === 'group' ? 'Group stage' : hillGames ? 'First round' : 'Qualifier';
        const tally = tables.get(name) ?? { wins: 0, losses: 0, at: steps.push({ text: '', won: false }) - 1 };
        tables.set(name, { ...tally, wins: tally.wins + (r.won ? 1 : 0), losses: tally.losses + (r.won ? 0 : 1) });
      } else {
        steps.push({ text: `${r.won ? 'Beat' : 'Lost to'} ${nameOf(r.opponentId)} ${r.wins}–${r.losses}`, won: r.won });
      }
    }
    for (const [name, { wins, losses, at }] of tables) steps[at] = { text: `${name} ${wins}–${losses}`, won: wins >= losses };
    const shown = steps.slice(0, 6);
    const won = road.filter((r) => r.won).length;
    pages.push({
      key: 'road',
      items: [
        line('Your road', paper, { bar: true }),
        ...shown.map((r) => line(r.text, r.won ? paper : faint, { maxHeight: 56 })),
        ...(steps.length > shown.length ? [line(`and ${steps.length - shown.length} more`, faint, { maxHeight: 34 })] : []),
        say(
          mine
            ? won === road.length ? 'Unbeaten.' : 'All the way to the top.'
            : yourFinal ? 'One match from the title.' : `${n(won, 'match', 'matches')} won, ${road.length - won} lost.`,
        ),
      ],
    });
  }

  // The hero that carried you.
  if (carry) {
    pages.push({
      key: 'carry',
      hero: { id: carry.characterId, ink: paper },
      items: [
        line('The hero that carried you', paper, { bar: true }),
        line(heroName(carry.characterId), paper, { maxHeight: 130 }),
        line(`${n(carry.wins, 'win', 'wins')} in ${n(carry.picks, 'game', 'games')}`, paper, { count: true }),
        say(carry.wins === carry.picks ? 'Never let you down.' : 'Did the heavy lifting.'),
      ],
    });
  }

  // The game that got away: only a close one.
  const gap = gotAway ? gotAway.kills - gotAway.theirKills : 0;
  if (gotAway && gap >= -5) {
    pages.push({
      key: 'away',
      ...(gotAway.hero !== null ? { hero: { id: gotAway.hero, ink: red, crumble: true } } : {}),
      items: [
        line('The one that got away', red),
        line(gotAway.hero !== null ? heroName(gotAway.hero) : `Match ${gotAway.matchNo}`, red, { maxHeight: 130 }),
        line(`${gotAway.kills}–${gotAway.theirKills} against ${nameOf(gotAway.opponentId)}${gotAway.theirHero !== null ? ` on ${heroName(gotAway.theirHero)}` : ''}`, red, { bar: true }),
        say(gap > 0 ? 'More kills. Still lost.' : gap === 0 ? 'Level on kills, not on the result.' : gap === -1 ? 'One kill short.' : 'So close.'),
      ],
    });
  }

  // Cards played.
  if (cards.length > 0) {
    const shown = cards.slice(0, 5);
    const yours = cards.filter((c) => c.userId === userId).length;
    pages.push({
      key: 'cards',
      items: [
        line(n(cards.length, 'card', 'cards'), paper, { maxHeight: 150, count: true }),
        line('played', paper, { bar: true }),
        { kind: 'gap', height: 10 },
        ...shown.map((c) => line(`${nameOf(c.userId)}: ${c.name}${c.state === 'blocked' ? ', warded' : c.state === 'cancelled' ? ', undone' : ''}`, c.state === 'applied' ? paper : faint, { maxHeight: 40 })),
        ...(cards.length > shown.length ? [line(`and ${cards.length - shown.length} more`, faint, { maxHeight: 34 })] : []),
        say(yours === 0 ? 'None of them yours.' : yours === cards.length ? 'Every one of them yours.' : `${yours} of them yours.`),
      ],
    });
  }
  pages.push({ key: 'poster', items: [], poster: true });
  return pages;
}

/**
 * The tournament's poster, to share (owner 2026-12-18): the title, your name, how far you went and the
 * hero that carried you, printed over that hero. Gold when you won it; it only brags.
 */
export function tournamentPoster(view: TournamentView, userId: number): Poster {
  const { tournament: t, nameOf, heroName } = view;
  const { final, road, carry } = tournamentStory(t, view.matches, userId);
  const mine = t.championUserId === userId;
  const ink = mine ? gold : paper;
  const won = road.filter((r) => r.won).length;
  const inFinal = !!final && road.some((r) => r.seriesId === final.series.id);
  const score = final ? `${Math.max(final.series.wins1, final.series.wins2)}–${Math.min(final.series.wins1, final.series.wins2)}` : '';
  const brags = [
    mine ? (final ? `Won the final ${score}` : t.format === 'king_of_the_hill' ? `${HILL_WINS} wins as king` : t.format === 'lucky_lives' ? (t.entries.some((e) => e.userId !== userId && (e.livesLeft ?? 0) > 0) ? 'Most lives left' : 'The last one in') : wonBy(t, nameOf)) : inFinal ? 'Reached the final' : won > 0 ? `${won} ${won === 1 ? 'match' : 'matches'} won` : null,
    carry ? `Carried by ${heroName(carry.characterId)}` : null,
  ].filter((s): s is string => !!s);
  const name = nameOf(userId);
  return {
    spec: { ink, lines: [{ text: mine ? `♛ ${t.title}` : t.title, bar: true, ink }, { text: name, ink }, ...brags.map((text) => ({ text, ink }))] },
    hero: carry?.characterId ?? null,
    file: ['arena', name, t.title].join('-').normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase(),
    label: `${name}'s ${t.title} poster`,
  };
}
