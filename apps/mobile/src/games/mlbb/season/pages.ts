import { formatWinPct } from '@arena/shared';

import type { SeasonView } from '@/src/games/mlbb/season/useSeason';
import { INK } from '@/src/ui/press/press';

/** One thing on a recap page, top to bottom. */
export type Item =
  /** count: its numbers tick up from nothing. */
  | { kind: 'line'; text: string; ink: string; bar?: boolean; maxHeight?: number; count?: boolean }
  | { kind: 'gap'; height: number }
  | { kind: 'strip'; results: boolean[] }
  | { kind: 'tally'; count: number; ink: string }
  | { kind: 'say'; text: string };

export interface Page {
  key: string;
  items: Item[];
  /** A hero printed above the words. crumble: falling apart. */
  hero?: { id: number; ink: string; crumble?: boolean };
  poster?: true;
  /** Gold dust bursts from its crown: a page you won. */
  burst?: boolean;
}

const { paper, gold, red, faint } = INK;
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const line = (text: string, ink: string = paper, rest: { bar?: boolean; maxHeight?: number; count?: boolean } = {}): Item => ({ kind: 'line', text, ink, ...rest });
const say = (text: string): Item => ({ kind: 'say', text });

/**
 * The recap's pages (user pick 2026-12-16), from the player's own season; a page with nothing to say is
 * left out. Someone who didn't play only sees how it ended.
 */
export function recapPages(view: SeasonView, userId: number): Page[] {
  const { story, table, heroName, nameOf, season } = view;
  const { line: me, main, best, drop, rival } = story;
  const pages: Page[] = [];

  // How it ended: the top three, and you.
  const shown = table.map((r, i) => ({ ...r, place: i + 1 })).filter((r, i) => i < 3 || r.userId === userId);
  pages.push({
    key: 'over',
    burst: view.champion,
    items: [
      line(season.name),
      line('is over'),
      { kind: 'gap', height: 18 },
      ...shown.map((r) => line(`${r.place} ${r.name} ${r.wins}–${r.losses}`, r.champion ? gold : r.userId === userId ? paper : faint, { bar: r.champion, maxHeight: 64 })),
    ],
  });
  if (me.played === 0) return pages;

  pages.push({
    key: 'record',
    burst: view.champion,
    items: [
      ...(view.champion ? [line(`${season.name} champion`, gold, { bar: true })] : [line('You went')]),
      line(`${me.wins}–${me.losses}`, view.champion ? gold : paper, { count: true }),
      { kind: 'gap', height: 10 },
      { kind: 'strip', results: story.results },
      say(`You won ${formatWinPct(me.wins, me.played).replace('.0%', '%')} of your matches.${story.bestStreak > 1 ? ` Longest run: ${story.bestStreak} in a row.` : ''}`),
    ],
  });

  const same = !!main && main.characterId === drop?.characterId;
  if (main && main.picks > 1) {
    pages.push({
      key: 'main',
      hero: { id: main.characterId, ink: paper },
      items: [
        line('Your most played hero', paper, { bar: true }),
        line(heroName(main.characterId), paper, { maxHeight: 130 }),
        line(`${main.picks} matches, ${n(main.wins, 'win', 'wins')}`, paper, { count: true }),
        say(main.wins === main.picks ? 'Never lost together.' : same ? 'Loyal. Not smart.' : 'Through good and bad.'),
      ],
    });
  }
  // The hero that carried you (phase 6): the most wins, when that isn't the hero on the page before.
  const carry = story.carry;
  if (carry && (carry.characterId !== main?.characterId || main.picks <= 1)) {
    pages.push({
      key: 'carry',
      hero: { id: carry.characterId, ink: paper },
      items: [
        line('The hero that carried you', paper, { bar: true }),
        line(heroName(carry.characterId), paper, { maxHeight: 130 }),
        line(`${n(carry.wins, 'win', 'wins')} in ${n(carry.picks, 'match', 'matches')}`, paper, { count: true }),
        say(carry.wins === carry.picks ? 'Never lost together.' : main && carry.characterId !== main.characterId ? 'Not your most played. Your most wins.' : 'More wins than any other.'),
      ],
    });
  }
  if (drop) {
    const instead = !best ? '' : best.wins === best.picks ? `${heroName(best.characterId)} never lost with you.` : `${heroName(best.characterId)} won you ${best.wins} of ${best.picks}.`;
    const lead = same && main.picks > 1 ? 'Yes, the same one.' : '';
    pages.push({
      key: 'drop',
      hero: { id: drop.characterId, ink: red, crumble: true },
      items: [
        line('Time to let go of', red),
        line(heroName(drop.characterId), red, { maxHeight: 130 }),
        line(`${n(drop.wins, 'win', 'wins')}, ${n(drop.picks - drop.wins, 'loss', 'losses')}`, red, { bar: true }),
        say([lead, instead].filter(Boolean).join(' ') || "It's not you. It's them."),
      ],
    });
  }

  if (rival) {
    const up = rival.wins > rival.losses;
    const even = rival.wins === rival.losses;
    const name = line(nameOf(rival.userId), paper, { maxHeight: 150 });
    const more = Math.max(rival.wins, rival.losses);
    const less = Math.min(rival.wins, rival.losses);
    pages.push({
      key: 'rival',
      items: [
        { kind: 'tally', count: more, ink: up ? gold : paper },
        ...(less > 0 ? [{ kind: 'tally', count: less, ink: even ? paper : faint } as Item] : []),
        { kind: 'gap', height: 12 },
        ...(even ? [line('Dead even with'), name] : up ? [line('You owned'), name] : [name, line('owned you')]),
        line(`${more}–${less}`, up ? gold : paper, { bar: true, count: true }),
      ],
    });
  }

  // Your tournaments (phase 6): how many, the ones you won, else the finals you reached.
  const { played, won, finals } = view.tournaments;
  if (played > 0) {
    pages.push({
      key: 'tournaments',
      burst: won.length > 0,
      items: [
        line(String(played), paper, { maxHeight: 170, count: true }),
        line(played === 1 ? 'tournament' : 'tournaments'),
        { kind: 'gap', height: 14 },
        ...won.slice(0, 4).map((title, i) => line(`♛ ${title}`, gold, { bar: i === 0 })),
        ...(won.length > 4 ? [line(`and ${won.length - 4} more`, gold)] : []),
        say(
          won.length > 0
            ? `You won ${won.length === played ? (played === 1 ? 'it' : 'every one') : `${won.length} of them`}.`
            : finals > 0
              ? `${n(finals, 'final', 'finals')}, no crown yet.`
              : 'No final yet. Next season.',
        ),
      ],
    });
  }

  const { taken, held, target } = view;
  if (taken.length === 1) {
    pages.push({
      key: 'titles',
      burst: taken[0]!.kept,
      items: [
        line('You took'),
        ...taken[0]!.title.split(' ').reduce<string[]>((rows, w) => {
          // Short words (of, the) share a line with the next one.
          const last = rows[rows.length - 1];
          if (last !== undefined && last.split(' ').pop()!.length <= 3) rows[rows.length - 1] = `${last} ${w}`;
          else rows.push(w);
          return rows;
        }, []).map((w) => line(w, gold, { maxHeight: 110 })),
        line(taken[0]!.kept ? '♛ Still yours next season' : 'and lost it again', taken[0]!.kept ? gold : faint, { bar: true }),
        say(taken[0]!.kept ? 'Until somebody beats you for it.' : 'You know who has it. Go and get it.'),
      ],
    });
  } else if (taken.length > 1) {
    pages.push({
      key: 'titles',
      burst: held.length > 0,
      items: [
        line('You took', paper),
        line(`${taken.length} titles`, paper),
        { kind: 'gap', height: 14 },
        ...taken.slice(0, 5).map((t) => line(`${t.kept ? '♛ ' : ''}${t.title}`, t.kept ? gold : faint, { bar: t.kept })),
        say(held.length > 0 ? 'The crowned ones stay yours until somebody beats you.' : 'And lost them all again.'),
      ],
    });
  } else if (held.length > 0) {
    pages.push({
      key: 'titles',
      burst: true,
      items: [line('Still yours'), ...held.slice(0, 4).map((t) => line(`♛ ${t}`, gold, { bar: true })), say('Nobody could take it from you.')],
    });
  } else {
    pages.push({
      key: 'titles',
      items: [line('Zero', paper, { maxHeight: 190 }), line('titles'), say(target ? `${target.by} holds ${target.title}. Go and take it.` : 'Nobody holds one yet. Be the first.')],
    });
  }

  pages.push({ key: 'poster', items: [], poster: true });
  return pages;
}
