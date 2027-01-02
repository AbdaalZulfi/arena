import { seriesLabel, type Series, type Tournament } from '@/src/core/tournaments/api';

/** Where a side of a knockout match comes from. */
export type Feed = { seed: number } | { won: Series } | { lost: Series };

/** Double elimination's knockout by what its matches are (TournamentEngine.generateDoubleElimination). */
export interface Shape {
  grand?: Series;
  upperFinal?: Series;
  /** One with three seeds, two with four, none with two players. */
  semis: Series[];
  lowerFinal?: Series;
  /** Lower round 1: only with four seeds. */
  lowerFirst?: Series;
}

export function shapeOf(t: Tournament): Shape {
  const of = (stage: string) => t.series.filter((s) => s.stage === stage).sort((a, b) => a.round - b.round || a.slot - b.slot);
  const upper = of('upper');
  const lower = of('lower');
  return {
    grand: of('grand')[0],
    upperFinal: upper[upper.length - 1],
    semis: upper.slice(0, -1),
    lowerFinal: lower[lower.length - 1],
    lowerFirst: lower.length > 1 ? lower[0] : undefined,
  };
}

/**
 * Who goes where (TournamentEngine.progressDoubleElimination): 4 seeds: semis 1v4 and 2v3, their winners
 * meet in the upper final and their losers in lower round 1; the upper final's loser meets that winner in
 * the lower final. 3 seeds: semi 2v3, upper final 1 v the semi winner, lower final the two who lost.
 * The grand final: upper final winner v lower final winner.
 */
export function feedsOf({ grand, upperFinal: uf, semis, lowerFinal: lf, lowerFirst: l1 }: Shape): Map<number, [Feed, Feed]> {
  const feeds = new Map<number, [Feed, Feed]>();
  if (!grand || !uf || !lf) return feeds;
  const [s1, s2] = semis;
  if (s1 && s2 && l1) {
    feeds.set(s1.id, [{ seed: 1 }, { seed: 4 }]);
    feeds.set(s2.id, [{ seed: 2 }, { seed: 3 }]);
    feeds.set(uf.id, [{ won: s1 }, { won: s2 }]);
    feeds.set(l1.id, [{ lost: s1 }, { lost: s2 }]);
    feeds.set(lf.id, [{ lost: uf }, { won: l1 }]);
  } else if (s1) {
    feeds.set(s1.id, [{ seed: 2 }, { seed: 3 }]);
    feeds.set(uf.id, [{ seed: 1 }, { won: s1 }]);
    feeds.set(lf.id, [{ lost: s1 }, { lost: uf }]);
  }
  feeds.set(grand.id, [{ won: uf }, { won: lf }]);
  return feeds;
}

/** A match in a sentence: "the final", "rung 1", "the upper final". */
export function inWords(t: Tournament, s: Series): string {
  const l = seriesLabel(t, s).toLowerCase();
  return l.startsWith('the ') || /\d$/.test(l) ? l : `the ${l}`;
}

/** What a knockout match is for, in one sentence: where its winner goes, and its loser. */
export function stakes(t: Tournament, s: Series, nameOf: (id: number | null | undefined) => string): string {
  if (t.format === 'challenge') return 'The winner takes both titles.';
  if (s.stage === 'climb') {
    const rungs = t.series.filter((x) => x.stage === 'climb');
    const next = rungs[rungs.findIndex((x) => x.id === s.id) + 1];
    if (!next) return 'The winner takes the title.';
    const waits = next.player2Id != null ? ` to play ${nameOf(next.player2Id)}` : '';
    return `The winner climbs to ${inWords(t, next)}${waits}. The loser is out.`;
  }
  if (s.stage === 'grand' || s.stage === 'decider') return 'The winner takes the title.';
  const to = (how: 'won' | 'lost') => {
    for (const [id, feed] of feedsOf(shapeOf(t))) {
      if (feed.some((f) => how in f && (f as { won?: Series; lost?: Series })[how]?.id === s.id)) return t.series.find((x) => x.id === id);
    }
    return undefined;
  };
  const [up, down] = [to('won'), to('lost')];
  return `The winner goes to ${up ? inWords(t, up) : 'the next match'}. ${down ? `The loser drops to ${inWords(t, down)}.` : 'The loser is out.'}`;
}
