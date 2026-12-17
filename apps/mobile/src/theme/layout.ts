import { useWindowDimensions } from 'react-native';

/**
 * The three layouts (PLAN.md 8, "Tablets and desktops", user decision 2026-12-17), by window width:
 * phone under 700 (bottom tabs), tablet 700 to 959 (an icon rail, one or two columns), desktop from
 * 960 (two and three columns; the rail is a full side panel from 1280).
 */
export type LayoutSize = 'phone' | 'tablet' | 'desktop';

export const TABLET_MIN = 700;
export const DESKTOP_MIN = 960;
export const PANEL_MIN = 1280;
/** The icon rail and the full side panel. */
export const RAIL_WIDTH = 84;
export const PANEL_WIDTH = 240;

export function layoutOf(width: number): LayoutSize {
  return width >= DESKTOP_MIN ? 'desktop' : width >= TABLET_MIN ? 'tablet' : 'phone';
}

export interface Layout {
  size: LayoutSize;
  /** Not a phone: the side rail or panel, and pages that use the width. */
  wide: boolean;
  desktop: boolean;
  /** Width of the navigation on the left (0 on phones). */
  navWidth: number;
  /** What's left for the page. */
  pageWidth: number;
  /** Page padding left and right. */
  gutter: number;
}

export function useLayout(): Layout {
  const { width } = useWindowDimensions();
  const size = layoutOf(width);
  const navWidth = size === 'phone' ? 0 : size === 'desktop' && width >= PANEL_MIN ? PANEL_WIDTH : RAIL_WIDTH;
  const gutter = size === 'desktop' ? 32 : size === 'tablet' ? 24 : 20;
  return { size, wide: size !== 'phone', desktop: size === 'desktop', navWidth, pageWidth: width - navWidth, gutter };
}
