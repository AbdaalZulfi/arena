import { memo, useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useInk } from '@/src/games/mlbb/season/useSeason';
import { themeName } from '@/src/theme/tokens';
import { halftone } from '@/src/ui/press/press';
import { Print } from '@/src/ui/press/Print';

interface Props {
  /** A hero with a stored portrait; null draws nothing. */
  heroId: number | null;
  width: number;
  height: number;
  ink: string;
  /** Where the face sits when the box crops it: 0 its top, 1 its bottom. */
  focusY?: number;
  /** The fades, as halftone() takes them (fractions of the printed square). */
  fadeFrom?: number;
  fadeIn?: number;
  fadeSides?: number;
  /**
   * 'art': print the 500 px painting (its finer grid, user decision 2026-12-17), from the face until it
   * has loaded or when the hero has none.
   */
  source?: 'face' | 'art';
  /** Dot spacing in px; by default one dot per point of the ink grid. */
  cell?: number;
  /** The light page: ink where it's dark (defaults to the theme). */
  negative?: boolean;
  /** How much of the hero's own colour comes through the ink, 0 to 1. */
  tint?: number;
  /** Only inside this polygon, in the box's own px ("x,y x,y ..."). */
  clip?: string;
  /** Dots grow in, like ink coming through. */
  press?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * A hero printed in ink dots, filling a box of any shape (PLAN.md 8.2, 8.4): Moonton's portraits are
 * only 100 to 150 px, and as a halftone they stay sharp at any size. The square portrait covers the box
 * like a photo would; the box clips it. Portraits need a sign-in, so a guest gets nothing here.
 */
export const HeroInk = memo(function HeroInk({ heroId, width, height, ink, focusY = 0.3, fadeFrom = 0.6, fadeIn = 0, fadeSides = 0, cell, negative, press, clip, tint, source = 'face', style }: Props) {
  const face = useInk(heroId);
  const art = useInk(source === 'art' ? heroId : null, 'art');
  const grid = art.grid ?? face.grid;
  const size = Math.max(width, height);
  const x = (width - size) / 2;
  const y = (height - size) * focusY;
  const shapes = useMemo(
    () =>
      grid && width > 0 && height > 0
        ? halftone(grid, { x, y, size, ink, fadeFrom, fadeIn, fadeSides, cell, tint, negative: negative ?? themeName === 'light' }).still
        : null,
    [grid, x, y, size, ink, fadeFrom, fadeIn, fadeSides, cell, tint, negative, width, height],
  );
  return (
    <View style={[styles.root, { width, height }, style]} pointerEvents="none">
      {shapes && <Print key={`${heroId}-${ink}-${art.grid ? 'art' : 'face'}`} box={{ width, height }} shapes={shapes} press={press} clip={clip} />}
    </View>
  );
});

const styles = StyleSheet.create({ root: { overflow: 'hidden' } });
