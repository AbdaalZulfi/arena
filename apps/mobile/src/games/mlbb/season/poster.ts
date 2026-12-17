import type { SeasonView } from '@/src/games/mlbb/season/useSeason';
import { halftone, INK, rect, setLine, type InkGrid, type Shape } from '@/src/ui/press/press';

/** A phone story's size. */
export const POSTER = { width: 1080, height: 1920 } as const;

const EDGE = 48;
const WIDTH = POSTER.width - EDGE * 2;
const GAP = 24;

export interface PosterLine {
  text: string;
  bar?: boolean;
  ink: string;
}

/** What the poster says, as plain data: a screen memoises the drawing on it, not on the live season view. */
export interface PosterSpec {
  lines: PosterLine[];
  /** The face's ink. */
  ink: string;
}

/**
 * The poster only brags (the recap does the roasting): the two best true things about the season, best
 * first. A losing record isn't mentioned.
 */
export function brags({ story, heroName }: Pick<SeasonView, 'story' | 'heroName'>, champion: boolean): string[] {
  const { line, bestStreak, best, role } = story;
  const record = `${line.wins} ${line.wins === 1 ? 'win' : 'wins'}, ${line.losses} ${line.losses === 1 ? 'loss' : 'losses'}`;
  const all = [
    (champion || line.wins > line.losses) && record,
    bestStreak >= 5 && `${bestStreak} wins in a row`,
    best && best.wins === best.picks && `Unbeaten with ${heroName(best.characterId)}`,
    role && `Best as ${role.name}: ${role.wins}–${role.losses}`,
    best && best.wins < best.picks && `${best.wins} wins with ${heroName(best.characterId)}`,
    bestStreak >= 3 && bestStreak < 5 && `${bestStreak} wins in a row`,
    line.wins > 0 && line.wins <= line.losses && `${line.wins} ${line.wins === 1 ? 'win' : 'wins'}`,
  ].filter((s): s is string => !!s);
  return all.length ? all.slice(0, 2) : ['Just getting started'];
}

/**
 * The share poster (PLAN.md 8.8, user pick 2026-12-16): a boxing poster. The hero in ink dots on top,
 * then lines of wood type, each as wide as the sheet. Gold is for the season's champion, and for titles.
 */
export function posterSpec(view: SeasonView): PosterSpec {
  const { champion } = view;
  const ink = champion ? INK.gold : INK.paper;
  const titles = view.held.slice(0, 2);
  const lines: PosterLine[] = [
    { text: champion ? `${view.season.name} champion` : `${view.league} ${view.season.name}`, bar: true, ink },
    { text: view.name, ink },
    ...brags(view, champion).map((text) => ({ text, ink })),
    ...titles.map((t, i) => ({
      text: `♛ ${t}${i === 1 && view.held.length > 2 ? ` +${view.held.length - 2}` : ''}`, bar: true, ink: INK.gold,
    })),
  ];
  return { lines, ink };
}

/** The poster drawn from its spec (posterSpec), with the face in ink when there's a grid. */
export function posterShapes({ lines, ink }: PosterSpec, grid: InkGrid | null): Shape[] {
  // From the bottom up, the last line first. No name or logo at the foot (user decision 2026-12-16).
  const shapes: Shape[] = [];
  let y = POSTER.height - EDGE;
  for (const line of [...lines].reverse()) {
    const pad = line.bar ? 22 : 0;
    const set = setLine(line.text, WIDTH - pad * 2, { maxHeight: 460 });
    if (!set.height) continue;
    y -= set.height + pad * 2;
    if (line.bar) shapes.push({ d: rect(EDGE, y, WIDTH, set.height + pad * 2), ink: line.ink });
    shapes.push({ d: setLine(line.text, WIDTH - pad * 2, { x: EDGE + pad, y: y + pad, maxHeight: 460 }).d, ink: line.bar ? INK.sheet : line.ink });
    y -= GAP;
  }
  if (!grid) return shapes;
  // The face fills the sheet's width; with a lot of type it slides under it a little.
  const size = POSTER.width * 1.11;
  return [...halftone(grid, { x: -60, y: Math.min(0, y - size * 0.62), size, ink, fadeFrom: 0.55 }).still, ...shapes];
}

/** "arena-rauf-season-1". */
export const posterFile = (view: SeasonView) =>
  ['arena', view.name, view.season.name].join('-').normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase();
