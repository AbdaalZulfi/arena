import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Burst, countIn, FillingBar, PageIn, PressIn, Slam, Stamp, startOf, useCountUp, Wipe } from '@/src/games/mlbb/season/motion';
import type { Item, Page } from '@/src/games/mlbb/season/pages';
import { useInk } from '@/src/games/mlbb/season/useSeason';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, space } from '@/src/theme/tokens';
import { halftone, INK, rect, setLine } from '@/src/ui/press/press';
import { Print } from '@/src/ui/press/Print';
import { IconButton } from '@/src/ui/IconButton';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

/** The widest a page gets: on a tablet or a computer it stays a phone-sized sheet in the middle. */
const SHEET = 430;
const GAP = 10;
const BAR_PAD = 9;
const SAY = 58;
const STRIP = 150;

interface Props {
  /** null while loading or when it couldn't be loaded. */
  pages: Page[] | null;
  loading: boolean;
  /** What to say when it couldn't be loaded. */
  failed: string;
  /** The poster page's poster, at most maxHeight tall. */
  poster?: (maxHeight: number) => ReactNode;
  onClose: () => void;
}

/**
 * A recap as a story (PLAN.md 8.8, user pick 2026-12-16): a few poster pages. Tap the right side for the
 * next one, the left for the one before. The season recap and the tournament recap are both told in it.
 */
export function StoryPlayer({ pages: given, loading, failed, poster, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { wide, desktop } = useLayout();
  // The pages are new objects on every live update; as plain data they keep their identity until what
  // they say changes, so a page's print and column aren't worked out again.
  const spec = useMemo<string>(() => JSON.stringify(given ?? []), [given]);
  const pages = useMemo<Page[]>(() => JSON.parse(spec) as Page[], [spec]);
  const [at, setAt] = useState<number>(0);
  // Which way the last page was turned: the next one comes in from that side.
  const [direction, setDirection] = useState<number>(1);
  const page = pages[Math.min(at, pages.length - 1)];
  // The next page's hero is fetched while this one is read.
  useInk(pages[at + 1]?.hero?.id ?? null);

  const go = useCallback(
    (step: number) => {
      const next = at + step;
      if (next < 0) return;
      if (next >= pages.length) return onClose();
      if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setDirection(step);
      setAt(next);
    },
    [at, pages.length, onClose],
  );
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Escape') onClose();
    };
    webWindow()?.addEventListener('keydown', onKey);
    return () => webWindow()?.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  if (!given || !page) {
    return (
      <View style={[styles.root, styles.plain, { paddingTop: insets.top }]}>
        {loading ? <StateView loading /> : <StateView message={failed} action={{ label: 'Close', onPress: onClose }} />}
      </View>
    );
  }

  // Tablets and desktops (PLAN.md 8, user decision 2026-12-17): the whole window, as a landscape
  // spread on a desktop (print on one half, type on the other) or print over type on a tablet.
  const width = wide ? window.width : Math.min(window.width, SHEET);
  const top = insets.top + 58;
  const bottom = insets.bottom + space.section;
  return (
    <View style={styles.root}>
      {/* The sheet is dark in every theme. */}
      <StatusBar style="light" />
      <View style={[styles.sheet, { width }]}>
        {page.poster ? (
          <View style={[styles.posterPage, { paddingTop: top, paddingBottom: bottom }]}>
            {poster?.(window.height - top - bottom - (wide ? 0 : 72))}
          </View>
        ) : (
          <PageIn key={page.key} direction={direction}>
            {wide ? (
              <SpreadView page={page} width={width} height={window.height} top={top} bottom={bottom} desktop={desktop} />
            ) : (
              <PageView page={page} width={width} height={window.height} top={top} bottom={bottom} />
            )}
          </PageIn>
        )}

        <View style={[styles.bars, wide && styles.barsWide, { top: insets.top + (wide ? 22 : 12) }]} pointerEvents="none">
          {pages.map((p, i) =>
            i === at ? <FillingBar key={`${p.key}-on`} style={styles.bar} on={styles.barOn} /> : <View key={p.key} style={[styles.bar, i < at && styles.barOn]} />,
          )}
        </View>
        {/* On the poster page only its edges turn the page, so Share stays tappable. */}
        <Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={at === 0} onPress={() => go(-1)}
          style={[styles.tap, { top, left: 0, width: page.poster ? space.edge : width * 0.33 }]} />
        {!page.poster && (
          <Pressable accessibilityRole="button" accessibilityLabel={at === pages.length - 1 ? 'Close' : 'Next'} onPress={() => go(1)}
            style={[styles.tap, { top, right: 0, width: width * 0.67 }]} />
        )}
        <View style={[styles.close, wide && styles.closeWide, { top: insets.top + (wide ? 2 : 18) }]}>
          <IconButton icon={X} label="Close" onPress={onClose} color={INK.paper} />
        </View>
      </View>
    </View>
  );
}

/** The browser's window (inside the component, "window" is its size). */
const webWindow = () => (typeof document === 'undefined' ? null : document.defaultView);

const textOf = (items: Item[]) =>
  items.map((i) => (i.kind === 'line' || i.kind === 'say' ? i.text.replace('♛ ', '') : i.kind === 'strip' ? `${i.results.filter(Boolean).length} wins of ${i.results.length}` : '')).filter(Boolean).join('. ');

/** How tall an item is at this width; every height is known before drawing, so a page always fits. */
function heightOf(item: Item, width: number): number {
  switch (item.kind) {
    case 'gap':
      return item.height;
    case 'say':
      return SAY;
    case 'strip':
      return STRIP;
    case 'tally':
      return tallySize(item.count, width).height;
    case 'line': {
      const pad = item.bar ? BAR_PAD : 0;
      return setLine(item.text, width - pad * 2, { maxHeight: item.maxHeight }).height + pad * 2;
    }
  }
}

const stackHeight = (items: Item[], width: number) => items.reduce((sum, i) => sum + heightOf(i, width), 0) + GAP * Math.max(0, items.length - 1);

function PageView({ page, width, height, top, bottom }: { page: Page; width: number; height: number; top: number; bottom: number }) {
  const full = width - space.edge * 2;
  const room = height - top - bottom - (page.hero ? height * 0.12 : 0);
  // A short screen gets a narrower column, so everything on the page still fits.
  const column = useMemo(() => {
    let w = full;
    while (w > 140 && stackHeight(page.items, w) > room) w -= 8;
    return w;
  }, [page, full, room]);
  const words = useMemo<number>(() => stackHeight(page.items, column), [page, column]);
  const { grid } = useInk(page.hero?.id ?? null);
  const burstX = space.edge + column / 2;
  const burstY = height - bottom - words;

  const hero = useMemo(() => {
    if (!grid || !page.hero) return null;
    const size = Math.min(width * (page.hero.crumble ? 1.05 : 1.15), height * 0.62);
    const y = Math.max(top - 30, height - bottom - words - size * 0.96);
    return halftone(grid, { x: (width - size) / 2 - (page.hero.crumble ? width * 0.03 : 0), y, size, ink: page.hero.ink, fadeFrom: 0.68, fadeIn: 0.16, crumble: page.hero.crumble });
  }, [grid, page.hero, width, height, top, bottom, words]);

  return (
    <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={textOf(page.items)}>
      {hero && (
        <PressIn>
          <Print box={{ width, height }} shapes={hero.still} press />
        </PressIn>
      )}
      {hero && hero.loose.length > 0 && (
        <Slam index={2} from={-26} style={StyleSheet.absoluteFill}>
          <Print box={{ width, height }} shapes={hero.loose} />
        </Slam>
      )}
      {/* Behind the words, so the dust never covers them. */}
      {page.burst && <Burst x={burstX} y={burstY + landingAt(page.items, column)} delay={startOf(landing(page.items)) + 260} />}
      <View style={[styles.words, { bottom, left: space.edge, width: full }]} pointerEvents="none">
        {page.items.map((item, i) => (
          <Placed key={i} item={item} index={i} width={column} />
        ))}
      </View>
    </View>
  );
}

/**
 * A page on a tablet or a desktop (PLAN.md 8, user decision 2026-12-17). Desktop: a landscape spread,
 * the hero printed on the left half and the type set as wide as the right half, in the middle of it.
 * Tablet: the print over the top half, the type under it as wide as the page. A page with a lot to
 * say gets a narrower column, so it always fits.
 */
function SpreadView({ page, width, height, top, bottom, desktop }: { page: Page; width: number; height: number; top: number; bottom: number; desktop: boolean }) {
  const half = width / 2;
  const edge = desktop ? 64 : 48;
  const full = desktop ? half - edge - 8 : width - edge * 2;
  const wordsTop = desktop ? top : Math.round(height * 0.5);
  const room = height - wordsTop - bottom;
  const column = useMemo(() => {
    let w = full;
    while (w > 160 && stackHeight(page.items, w) > room) w -= 8;
    return w;
  }, [page, full, room]);
  const words = useMemo<number>(() => stackHeight(page.items, column), [page, column]);
  const { grid } = useInk(page.hero?.id ?? null);
  const burstX = (desktop ? half + 8 : edge) + column / 2;
  const burstY = desktop ? Math.max(top, (height - words) / 2) : wordsTop;

  const hero = useMemo(() => {
    if (!grid || !page.hero) return null;
    const crumble = page.hero.crumble;
    if (desktop) {
      // The face fills its half top to bottom; its edges fade, so the half has no hard line.
      const size = Math.min(half * 1.15, height * 1.1);
      return halftone(grid, { x: (half - size) / 2, y: (height - size) / 2, size, ink: page.hero.ink, fadeFrom: 0.72, fadeIn: 0.06, fadeSides: 0.08, crumble });
    }
    const size = Math.min(width * 1.02, height * 0.56);
    return halftone(grid, { x: (width - size) / 2, y: Math.max(0, wordsTop - size * 0.98), size, ink: page.hero.ink, fadeFrom: 0.68, fadeIn: 0.1, crumble });
  }, [grid, page.hero, width, height, half, desktop, wordsTop]);

  return (
    <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={textOf(page.items)}>
      {hero && (
        <PressIn>
          <Print box={{ width, height }} shapes={hero.still} press />
        </PressIn>
      )}
      {hero && hero.loose.length > 0 && (
        <Slam index={2} from={-26} style={StyleSheet.absoluteFill}>
          <Print box={{ width, height }} shapes={hero.loose} />
        </Slam>
      )}
      {/* Behind the words, so the dust never covers them. */}
      {page.burst && <Burst x={burstX} y={burstY + landingAt(page.items, column)} delay={startOf(landing(page.items)) + 260} />}
      <View
        style={[styles.words, desktop ? { left: half + 8, top: Math.max(top, (height - words) / 2) } : { left: edge, top: wordsTop }, { width: full }]}
        pointerEvents="none">
        {page.items.map((item, i) => (
          <Placed key={i} item={item} index={i} width={column} />
        ))}
      </View>
    </View>
  );
}

/** The item a burst of gold comes from: the first gold bar (the crown), else the third item. */
const landing = (items: Item[]) => {
  const at = items.findIndex((i) => i.kind === 'line' && i.bar && i.ink === INK.gold);
  return at < 0 ? Math.min(2, items.length - 1) : at;
};

/** How far down the words that item's middle is. */
const landingAt = (items: Item[], width: number) => {
  const at = landing(items);
  return items.slice(0, at).reduce((sum, i) => sum + heightOf(i, width) + GAP, 0) + heightOf(items[at]!, width) / 2;
};

/** An item, brought in: a gold bar (a crown, a champion) stamped down, everything else slapped on from the side. */
function Placed({ item, index, width }: { item: Item; index: number; width: number }) {
  if (item.kind === 'line' && item.bar && item.ink === INK.gold) {
    return (
      <Stamp index={index}>
        <ItemView item={item} width={width} index={index} stamped />
      </Stamp>
    );
  }
  return (
    <Slam index={index} from={index % 2 ? 46 : -46}>
      <ItemView item={item} width={width} index={index} />
    </Slam>
  );
}

function ItemView({ item, width, index, stamped }: { item: Item; width: number; index: number; stamped?: boolean }) {
  const height = heightOf(item, width);
  if (item.kind === 'gap') return <View style={{ height }} />;
  if (item.kind === 'say') {
    return (
      <View style={[styles.say, { width, height }]}>
        <Text variant="body" color={INK.paper} style={styles.sayText}>
          {item.text}
        </Text>
      </View>
    );
  }
  if (item.kind === 'strip') return <Strip results={item.results} width={width} index={index} />;
  if (item.kind === 'tally') return <Tally count={item.count} ink={item.ink} width={width} index={index} />;
  if (item.count) return <CountedLine item={item} width={width} height={height} index={index} stamped={stamped} />;
  return <Line item={item} text={item.text} width={width} height={height} index={index} stamped={stamped} />;
}

type LineItem = Extract<Item, { kind: 'line' }>;

/** A line whose numbers tick up from nothing, set at the size the last number gets. */
function CountedLine({ item, ...rest }: { item: LineItem; width: number; height: number; index: number; stamped?: boolean }) {
  const p = useCountUp(rest.index);
  return <Line item={item} text={countIn(item.text, p)} {...rest} />;
}

function Line({ item, text, width, height, index, stamped }: { item: LineItem; text: string; width: number; height: number; index: number; stamped?: boolean }) {
  const pad = item.bar ? BAR_PAD : 0;
  // Round letters reach a little over the line and a comma hangs under it: the drawing has room for both.
  const over = Math.ceil(height * 0.04);
  const size = setLine(item.text, width - pad * 2, { maxHeight: item.maxHeight }).height;
  const type = setLine(text, width - pad * 2, { x: pad, y: pad + over, maxHeight: size });
  return (
    <View style={{ height }}>
      {/* A bar is rolled on under its words; a stamped one lands whole. */}
      {item.bar && (stamped ? <View style={[StyleSheet.absoluteFill, { backgroundColor: item.ink }]} /> : <Wipe index={index} width={width} height={height} color={item.ink} />)}
      <Svg width={width} height={Math.ceil(height * 1.25) + over} style={{ position: 'absolute', top: -over }}>
        <Path d={type.d} fill={item.bar ? INK.sheet : item.ink} />
      </Svg>
    </View>
  );
}

/** Every match in order: a win stands tall and gold, a loss is a stub. */
function Strip({ results, width, index }: { results: boolean[]; width: number; index: number }) {
  // Each match rises in turn, left to right.
  const p = useCountUp(index, 300 + results.length * 28);
  const step = width / results.length;
  const gap = Math.min(2, step * 0.25);
  const bars = (won: boolean) =>
    results
      .map((r, i) => {
        const g = Math.min(1, Math.max(0, (p * (results.length + 3) - i) / 3));
        if (r !== won || g === 0) return '';
        const h = (won ? STRIP : STRIP * 0.22) * g;
        return rect(i * step, STRIP - h, step - gap, h);
      })
      .join('');
  return (
    <Svg width={width} height={STRIP}>
      <Path d={bars(false)} fill={INK.loss} />
      <Path d={bars(true)} fill={INK.gold} />
    </Svg>
  );
}

/** Groups of five a row: three when they're few, more and smaller when they're many. */
function tallySize(count: number, width: number) {
  const groups = Math.ceil(count / 5);
  const columns = Math.max(3, Math.ceil(Math.sqrt(groups * 3)));
  const cell = width / (columns * 1.18 - 0.18);
  return { groups, columns, cell, height: Math.ceil(groups / columns) * cell * 1.05 };
}

/** Wins counted the old way: four strokes and a slash. */
function Tally({ count, ink, width, index }: { count: number; ink: string; width: number; index: number }) {
  const { groups, columns, cell, height } = tallySize(count, width);
  // Marked one stroke at a time, the way you'd count.
  const shown = Math.round(useCountUp(index, 200 + count * 45) * count);
  let d = '';
  for (let g = 0; g < groups; g++) {
    const left = (g % columns) * cell * 1.18;
    const down = Math.floor(g / columns) * cell * 1.05;
    const marks = Math.min(5, count - g * 5, shown - g * 5);
    if (marks <= 0) break;
    for (let i = 0; i < Math.min(4, marks); i++) {
      const x = left + cell * (0.14 + i * 0.22);
      d += `M${x + cell * 0.03} ${down + cell * (0.06 + ((i * 7 + g * 5) % 5) * 0.012)}L${x} ${down + cell * 0.94}`;
    }
    if (marks === 5) d += `M${left + cell * 0.02} ${down + cell * 0.74}L${left + cell * 0.96} ${down + cell * 0.28}`;
  }
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={ink} strokeWidth={cell * 0.1} fill="none" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: INK.sheet, alignItems: 'center' },
  plain: { backgroundColor: colors.bg, alignItems: 'stretch' },
  sheet: { flex: 1, overflow: 'hidden' },
  posterPage: { flex: 1 },
  bars: { position: 'absolute', left: space.lg, right: space.lg, flexDirection: 'row', gap: 4 },
  barsWide: { left: 40, right: 84, gap: 6 },
  closeWide: { right: space.lg },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(249,250,251,0.22)' },
  barOn: { backgroundColor: INK.paper },
  tap: { position: 'absolute', bottom: 0 },
  close: { position: 'absolute', right: space.sm },
  words: { position: 'absolute', gap: GAP },
  say: { justifyContent: 'flex-start', paddingTop: 6 },
  sayText: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22 },
});
