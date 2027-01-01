/**
 * What a Lucky Lives roll is worth (owner 2027-01-01; PLAN.md 3.9). Everyone starts at 10 and three fair dice
 * move it: each has two skulls (one life fewer), two zeros (nothing) and two pairs of swords (one more).
 * Three skulls are punished with one life fewer again, 6, the least there is; three swords earn one more, 14
 * (LIVES_EXTRA). Three zeros are just 10. The server draws the lives as the dice are
 * tapped (`Bracket.livesOf`, the same rule); this finds dice that show them.
 */
export type LivesMark = 'skull' | 'zero' | 'swords';
export type LivesKind = 'sum' | 'dud' | 'lucky';
export const LIVES_START = 10, LIVES_DUD = 6, LIVES_LUCKY = 14;
/** What three skulls or three swords add on top of their marks. */
export const LIVES_EXTRA: Record<LivesKind, number> = { sum: 0, dud: -1, lucky: 1 };
export const LIVES_WORTH: Record<LivesMark, number> = { skull: -1, zero: 0, swords: 1 };
const MARKS: LivesMark[] = ['skull', 'zero', 'swords'];
const any = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!;

export const kindOf = (marks: LivesMark[]): LivesKind => (marks.every((m) => m === 'skull') ? 'dud' : marks.every((m) => m === 'swords') ? 'lucky' : 'sum');
/** What three marks come to, in lives. */
export const livesOf = (marks: LivesMark[]): number => LIVES_START + marks.reduce((n, m) => n + LIVES_WORTH[m], 0) + LIVES_EXTRA[kindOf(marks)];

// Every way three dice can lie: 27, each as likely as the next, since a die has two of each mark.
const WAYS = MARKS.flatMap((a) => MARKS.flatMap((b) => MARKS.map((c) => [a, b, c])));
/** Three marks that come to these lives; with no lives asked, three fair dice. */
export function marksFor(lives: number | null): LivesMark[] {
  if (lives === null) return any(WAYS);
  const held = Math.max(LIVES_DUD, Math.min(LIVES_LUCKY, lives));
  const fits = WAYS.filter((way) => livesOf(way) === held);
  // 7 and 13 are the two numbers no dice come to (7 was the old rule's dud): the nearest throw, one further in.
  return any(fits.length ? fits : WAYS.filter((way) => Math.abs(livesOf(way) - LIVES_START) === 2 && (livesOf(way) < LIVES_START) === (held < LIVES_START)));
}
