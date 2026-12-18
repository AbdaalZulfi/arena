import { StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';

import { useUiScale } from '@/src/theme/scale';
import { space } from '@/src/theme/tokens';

/** Where things sit on the match screen, shared with the reveal so the names don't move between them. */
export function useMatchLayout() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const uiScale = useUiScale();
  // Small windows (each half under 130 points beside the VS) or text scaled down: the tighter layout.
  const compact = Math.floor((width - space.edge * 2 - 44 - space.sm * 2) / 2) < 130 || uiScale < 0.9;
  return { compact, barHeight: insets.top + space.xs + 44 };
}

/**
 * The role's diagonal, as fractions of the window's width: where it meets the top and the bottom. The
 * match page, its reveal and every role slice cut along this one line. Even on both ends (owner
 * 2026-12-18): as far from the right edge at the top as from the left edge at the bottom.
 */
export const DIAGONAL = { top: 0.64, bottom: 0.36 } as const;

/** The round's role colour on one half, cut on the diagonal (as on the Rounds cards). */
export function RoleSlice({ fill, width, height, opacity = 0.16 }: { fill: string; width: number; height: number; opacity?: number }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
      <Polygon points={`0,0 ${width * DIAGONAL.top},0 ${width * DIAGONAL.bottom},${height} 0,${height}`} fill={fill} fillOpacity={opacity} />
    </Svg>
  );
}
