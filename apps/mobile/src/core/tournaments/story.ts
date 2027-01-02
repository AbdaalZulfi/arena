import { ordinal } from '@arena/shared';

import { BOUNTY, bountyOf, bountyRounds, canCharge, HILL_WINS, hillOf, JOUST, ladderOf, ladderRounds, LAST_STEP, lastRoundGames, playable, stolenIn, table, wonBy, type Series, type Tournament } from '@/src/core/tournaments/api';
import { inWords, stakes } from '@/src/core/tournaments/knockout';

/**
 * A tournament in plain words (owner 2027-01-02: the brackets were "not really explaining what is happening"):
 * what is being played and what it's for, and where each player stands. Everything follows the results.
 */

type NameOf = (id: number | null | undefined) => string;
type Entry = Tournament['entries'][number];

const count = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const plays = (s: Series, id: number) => s.player1Id === id || s.player2Id === id;
const FIRST = ['qualifier', 'group', ...JOUST];

/** The games where everyone plays everyone: the whole of The Joust, the first round of the others. */
export const firstRound = (t: Tournament): Series[] => t.series.filter((s) => FIRST.includes(s.stage));

/** Lucky Lives: from this round a loss costs at least two lives, and after the last one the most lives wins (the server's Bracket). */
const HARD_ROUND = 4;
export const LIVES_ROUNDS = 5;
/** Lucky Lives: what a game costs in this round, in words. */
export const livesRule = (round: number): string => (round >= HARD_ROUND ? 'Every loss costs at least 2 lives now' : 'Every death costs a life');

/** Lucky Lives: the lives a player has left; 0 before they roll. */
export const livesLeft = (e: Entry): number => e.livesLeft ?? e.lives ?? 0;
/** They rolled, and have run out. */
export const isOut = (e: Entry): boolean => e.lives != null && livesLeft(e) === 0;

/** Lucky Lives: the champion, then by lives left, then those who ran out, the later the higher. */
export function livesOrder(t: Tournament): Entry[] {
  const games = t.series.filter((s) => s.stage === 'lives');
  // Match ids only go up: of two who went out in the same round, the later is higher.
  const last = (e: Entry) => Math.max(0, ...games.filter((s) => plays(s, e.userId)).flatMap((s) => s.matchIds));
  const champ = (e: Entry) => Number(t.championUserId != null && e.userId === t.championUserId);
  return [...t.entries].sort((a, b) =>
    champ(b) - champ(a) || Number(isOut(a)) - Number(isOut(b)) ||
    (isOut(a) ? (b.outInRound ?? 0) - (a.outInRound ?? 0) || last(b) - last(a) : livesLeft(b) - livesLeft(a)));
}

/** What's happening: the first line says it, the second says what it's for. */
export interface Story {
  now: string;
  then: string;
}

export function story(t: Tournament, nameOf: NameOf): Story {
  if (t.championUserId != null) return { now: `${nameOf(t.championUserId)} takes it.`, then: `${wonBy(t, nameOf)}.` };
  if (t.status === 'cancelled') return { now: 'It was cancelled.', then: 'Nobody won the title. This is how far it got.' };
  const first = firstRound(t);
  const left = first.filter((s) => s.winnerId == null).length;
  const open = t.series.filter((s) => playable(t, s));

  const level = open.find((s) => s.stage === 'decider');
  if (level) return { now: `${nameOf(level.player1Id)} and ${nameOf(level.player2Id)} finished level.`, then: 'One game decides it.' };

  if (t.format === 'lucky_lives') {
    const games = t.series.filter((s) => s.stage === 'lives');
    const round = games.reduce((n, s) => Math.max(n, s.round), 0);
    const toPlay = games.filter((s) => s.round === round && s.winnerId == null).length;
    const toRoll = t.entries.filter((e) => e.lives == null).map((e) => nameOf(e.userId));
    return {
      now: toRoll.length > 0 ? `${list(toRoll)} still ${toRoll.length === 1 ? 'has' : 'have'} to roll.` : `${round >= LIVES_ROUNDS ? 'Last round' : `Round ${round}`}, ${count(toPlay, 'game')} left.`,
      then: `${livesRule(round)}. ${round >= LIVES_ROUNDS ? 'After it, the most lives takes the title.' : 'The last one in takes the title.'}`,
    };
  }

  const ladder = ladderOf(t);
  if (ladder) {
    const games = t.series.filter((s) => s.stage === 'ladder');
    const round = games.reduce((n, s) => Math.max(n, s.round), 0);
    const toPlay = games.filter((s) => s.winnerId == null).length;
    const close = t.entries.filter((e) => ladder.steps.get(e.userId) === LAST_STEP).map((e) => nameOf(e.userId));
    const last = round >= ladderRounds(t.entries.length);
    return {
      now: close.length > 0 ? `${list(close)} ${close.length === 1 ? 'is' : 'are'} one win from the title.` : `${last ? 'Last round' : `Round ${round}`}, ${count(toPlay, 'game')} left.`,
      then: last ? 'After it, the highest player takes the title.' : 'A win takes you up a step, a loss down one.',
    };
  }

  const bounty = bountyOf(t);
  if (bounty) {
    const games = t.series.filter((s) => s.stage === 'bounty');
    const round = games.reduce((n, s) => Math.max(n, s.round), 0);
    const toPlay = games.filter((s) => s.winnerId == null).length;
    const last = round >= bountyRounds(t.entries.length);
    const top = Math.max(BOUNTY, ...bounty.prices.values());
    const wanted = [...bounty.prices].filter(([, p]) => p === top).map(([id]) => nameOf(id));
    return {
      now: top === BOUNTY ? `Everyone is worth ${BOUNTY} gold.` : `${list(wanted)} ${wanted.length === 1 ? 'is' : 'are'} the most wanted.`,
      then: `${last ? 'Last round' : `Round ${round} of ${bountyRounds(t.entries.length)}`}, ${count(toPlay, 'game')} left.`,
    };
  }

  // The Joust: who is in front and how far it is, then what this round is about.
  if (t.format === 'round_robin' && left > 0) {
    const last = t.series.filter((s) => s.stage === 'joust');
    const rows = table(t, JOUST);
    const level = rows.filter((r) => r.wins === rows[0]!.wins);
    const front = rows[0]!.wins === 0 || level.length === rows.length ? null
      : `${list(level.map((r) => nameOf(r.userId)))} ${level.length === 1 ? 'is' : 'are level'} in front`;
    const open = left + lastRoundGames(t) - last.length;
    if (last.length === 0) return { now: `${front ?? 'Everyone plays everyone'}, ${count(open, 'game')} left.`, then: 'Most wins takes the title. The Charges come in the last round.' };
    if (open === 1) return { now: `The last game: ${nameOf(last.find((s) => s.winnerId == null)?.player1Id)} v ${nameOf(last.find((s) => s.winnerId == null)?.player2Id)}.`, then: 'After it, most wins takes the title.' };
    return { now: `${front ?? 'The last round'}, ${count(open, 'game')} left.`, then: 'One Charge each. Win a game with a Charge on it and you take a win from the loser too.' };
  }

  if (left > 0) {
    const all = `Everyone plays everyone, ${count(left, 'game')} left.`;
    if (t.format === 'king_of_the_hill') return { now: all, then: 'Most wins is the first king.' };
    const through = t.entries.length > 4 ? 'The top 4 go through. ' : '';
    return { now: all, then: `${through}It decides who starts where in the bracket.` };
  }

  const hill = t.format === 'king_of_the_hill' ? hillOf(t) : null;
  if (hill) {
    const [king, next] = [nameOf(hill.king), nameOf(hill.line[0])];
    const wins = (hill.wins.get(hill.king) ?? 0) + 1;
    return {
      now: `${king} is king. ${next} plays for the hill.`,
      then: `If ${king} wins, ${wins >= HILL_WINS ? 'it\'s over and the title is theirs' : `that's ${wins} of ${HILL_WINS}`}. If ${next} wins, ${next} is king.`,
    };
  }

  const on = open[0];
  if (on && t.format === 'challenge') return { now: `${nameOf(on.player1Id)} and ${nameOf(on.player2Id)} play a best of ${on.winsNeeded * 2 - 1}.`, then: stakes(t, on, nameOf) };
  if (!on) return { now: 'Waiting for the next match.', then: '' };
  const pair = (s: Series) => `${nameOf(s.player1Id)} and ${nameOf(s.player2Id)}`;
  if (open.length === 1) return { now: `${pair(on)} play ${inWords(t, on)}.`, then: stakes(t, on, nameOf) };
  const same = open.every((s) => s.stage === on.stage);
  return {
    now: `Two matches to play: ${open.map((s) => `${nameOf(s.player1Id)} v ${nameOf(s.player2Id)}`).join(', ')}.`,
    // From different brackets, each says its own (the list under the picture).
    then: same ? 'The winners meet in the upper final. The losers drop to the lower bracket.' : '',
  };
}

/** One player's line: where they are, and the one figure that says how it's going. */
export interface Stand {
  userId: number;
  text: string;
  /** "2–1", "10", "Out"; King of the Hill shows its wins as dots instead. */
  figure: string | null;
  /** King of the Hill: wins as king. */
  pips?: number;
  out?: boolean;
}

/** Everyone, best placed first; once it's over, as they finished. */
export function standing(t: Tournament): Stand[] {
  const done = t.championUserId != null;
  const champFirst = (rows: Stand[]) => [...rows].sort((a, b) => Number(b.userId === t.championUserId) - Number(a.userId === t.championUserId));

  if (t.format === 'lucky_lives') {
    return livesOrder(t).map((e) => ({
      userId: e.userId,
      figure: e.lives == null ? '–' : String(livesLeft(e)),
      out: isOut(e),
      text: e.lives == null ? 'Still to roll' : isOut(e) ? `Out in round ${e.outInRound ?? 1}` : done ? `${count(livesLeft(e), 'life', 'lives')} left` : livesLeft(e) === e.lives ? 'No lives lost yet' : `Lost ${e.lives - livesLeft(e)} of ${e.lives} lives`,
    }));
  }

  const steps = ladderOf(t)?.steps;
  if (steps) {
    const games = t.series.filter((s) => s.stage === 'ladder' && s.winnerId != null);
    const rows = t.entries.map(({ userId: id }) => {
      const step = steps.get(id) ?? 0;
      const won = games.filter((s) => s.winnerId === id).length;
      const played = games.filter((s) => plays(s, id)).length;
      const tally = `${count(won, 'win')}, ${count(played - won, 'loss', 'losses')}`;
      const where = step === 0 ? 'Ground' : `Step ${Math.min(step, LAST_STEP)}`;
      const text = done ? `${where}, ${tally}` : step === LAST_STEP ? 'One win from the title' : played === 0 ? 'No games yet' : tally;
      return { userId: id, text, figure: where, step, won };
    });
    return champFirst(rows.sort((a, b) => b.step - a.step || b.won - a.won).map(({ step: _step, won: _won, ...r }) => r));
  }

  const bounty = bountyOf(t);
  if (bounty) {
    const rows = t.entries.map(({ userId: id }) => ({ userId: id, price: bounty.prices.get(id) ?? BOUNTY, gold: bounty.gold.get(id) ?? 0 }));
    return champFirst(rows.sort((a, b) => b.gold - a.gold || b.price - a.price).map((r) => ({ userId: r.userId, text: done ? '' : `Bounty ${r.price}`, figure: `${r.gold} gold` })));
  }

  const first = firstRound(t);
  if (t.format === 'round_robin') {
    const stolen = stolenIn(t);
    const decider = t.series.find((s) => s.stage === 'decider');
    const last = first.some((s) => s.stage === 'joust');
    return champFirst(table(t, JOUST).map((r) => {
      const id = r.userId;
      const mine = first.filter((s) => plays(s, id));
      const won = mine.filter((s) => s.winnerId === id).length;
      const played = mine.filter((s) => s.winnerId != null).length;
      const took = stolen.filter((s) => s.winnerId === id).length;
      const gave = stolen.filter((s) => plays(s, id) && s.winnerId !== id).length;
      const tally = [`Won ${won} of ${count(played, 'game')}`, took > 0 && `took ${took} more`, gave > 0 && `lost ${gave} to a Charge`].filter(Boolean).join(', ');
      const ready = last && !done && mine.some((s) => canCharge(t, s, id));
      const text = !done && decider && plays(decider, id) ? 'In the decider' : played === 0 ? 'No games yet' : `${tally}${ready ? '. Charge ready' : ''}`;
      return { userId: id, text, figure: count(r.wins, 'win') };
    }));
  }
  const hill = t.format === 'king_of_the_hill' ? hillOf(t) : null;
  if (hill) {
    const wins = (id: number) => hill.wins.get(id) ?? 0;
    const order = [hill.king, ...hill.line];
    if (done) return champFirst([...order].sort((a, b) => wins(b) - wins(a)).map((id) => ({ userId: id, text: `${count(wins(id), 'win')} as king`, figure: null, pips: wins(id) })));
    return order.map((id, i) => {
      const where = i === 0 ? 'King' : i === 1 ? 'Plays the king next' : `${ordinal(i)} in line`;
      return { userId: id, text: wins(id) === HILL_WINS - 1 ? `${where}, one win as king from the title` : where, figure: null, pips: wins(id) };
    });
  }

  // A Challenge's match, and the rungs of a Climb played before 2027-01-02.
  const rungs = t.series.filter((s) => s.stage === 'climb');
  const knockout = rungs.length > 0 ? rungs : t.series.filter((s) => ['upper', 'lower', 'grand'].includes(s.stage));
  const firstDone = first.every((s) => s.winnerId != null);
  if (knockout.length === 0 || !firstDone) {
    const rows = table(t, FIRST);
    return champFirst(rows.map((r, i) => {
      const left = first.filter((s) => plays(s, r.userId) && s.winnerId == null).length;
      const ahead = i === 0 && r.wins > (rows[1]?.wins ?? 0) && !done;
      const say = done ? `${count(r.wins, 'win')}, ${count(r.losses, 'loss', 'losses')}` : left > 0 ? `${count(left, 'game')} left` : 'All games played';
      return { userId: r.userId, text: ahead ? `In front, ${say.toLowerCase()}` : say, figure: `${r.wins}–${r.losses}` };
    }));
  }

  // The knockout: who is where, the furthest along first.
  const seeds = first.length > 0 ? table(t, FIRST).map((r) => r.userId) : t.entries.map((e) => e.userId);
  const rows = seeds.map((id, seed) => {
    const mine = knockout.filter((s) => plays(s, id)).sort((a, b) => a.round - b.round);
    const lost = mine.filter((s) => s.winnerId != null && s.winnerId !== id);
    const at = mine.find((s) => s.winnerId == null);
    const last = lost[lost.length - 1];
    const level = (s: Series | undefined) => (s ? knockout.indexOf(s) + 1 : 0);
    if (!at) {
      const won = id === t.championUserId;
      const text = won ? 'Won it' : t.format === 'challenge' ? 'Lost it' : last ? `Out in ${inWords(t, last)}` : 'Missed the bracket';
      return { userId: id, text, figure: won ? null : 'Out', out: !won, rank: won ? 1000 : level(last), seed };
    }
    const isReady = playable(t, at);
    const isOne = at.player1Id === id;
    const [w, l] = isOne ? [at.wins1, at.wins2] : [at.wins2, at.wins1];
    if (rungs.length > 0) {
      const final = at === rungs[rungs.length - 1];
      const up = rungs[rungs.indexOf(at) + 1];
      const text = !isReady ? `Waits in ${inWords(t, at)}${at.headStart2 > 0 && !isOne ? ', 1–0 up' : ''}` : `${count(at.winsNeeded - w, 'win')} from ${t.format === 'challenge' ? 'both titles' : final ? 'the title' : inWords(t, up!)}`;
      return { userId: id, text, figure: isReady ? `${w}–${l}` : final ? 'Final' : inWords(t, at), rank: 100 + level(at) + (isReady ? (w - l) / 10 : 0), seed };
    }
    const where = `${isReady ? 'In' : 'Waits for'} ${inWords(t, at)}`;
    return { userId: id, text: where, figure: `${lost.length} lost`, rank: 100 + (at.stage === 'grand' ? 50 : 0) - lost.length * 10, seed };
  });
  return rows.sort((a, b) => b.rank - a.rank || a.seed - b.seed).map(({ rank: _rank, seed: _seed, ...r }) => r);
}

/** Games played, points scored in them, and the champion's games won and lost. */
export function totals(t: Tournament): { games: number; points: number; won: number; lost: number } {
  const out = { games: 0, points: 0, won: 0, lost: 0 };
  for (const s of t.series) {
    out.games += s.matchIds.length;
    out.points += (s.score1 ?? 0) + (s.score2 ?? 0);
    if (t.championUserId == null || !plays(s, t.championUserId)) continue;
    const [one, two] = [s.wins1 - s.headStart1, s.wins2 - s.headStart2];
    out.won += s.player1Id === t.championUserId ? one : two;
    out.lost += s.player1Id === t.championUserId ? two : one;
  }
  return out;
}
