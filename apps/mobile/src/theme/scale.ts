import { useWindowDimensions } from 'react-native';

import { TABLET_MIN } from '@/src/theme/layout';

/** The reference window the type scale is designed for (a normal phone, portrait). */
const BASE_WIDTH = 390;
const BASE_HEIGHT = 760;
/** Never smaller than this, so split screen and pop-up windows stay readable; never larger than this. */
const MIN = 0.82;
const MAX = 1.12;

/**
 * Arena's "rem": one size factor from the window (PLAN.md 9.1). A narrow split screen or a small
 * pop-up window gets proportionally smaller text, a large phone a little larger, within 0.82–1.12.
 * The phone's own text size setting still applies on top (allowFontScaling stays on).
 */
export function uiScale(width: number, height: number): number {
  // Tablets and desktops keep the base size (PLAN.md 8): their pages use the room instead.
  if (width >= TABLET_MIN) return 1;
  const fit = Math.min(width / BASE_WIDTH, height / BASE_HEIGHT);
  return Math.round(Math.min(MAX, Math.max(MIN, fit)) * 100) / 100;
}

export function useUiScale(): number {
  const { width, height } = useWindowDimensions();
  return uiScale(width, height);
}

/** A font size (or line height) on the window scale. */
export function useScaled(size: number): number {
  return Math.round(size * useUiScale());
}
