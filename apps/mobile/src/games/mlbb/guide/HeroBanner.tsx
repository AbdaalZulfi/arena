import { memo, useId } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Defs, Image, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useArt, type ArtHero, type ArtInk } from '@/src/games/mlbb/heroes/useArt';
import { colors } from '@/src/theme/tokens';

/**
 * A hero's painting across the top of its guide page: the whole width, from the top, sinking into the page
 * colour towards the bottom so the name can stand on it. Never a painting fading in a round spot (owner
 * 2026-12-19: "weird concept" on the light page). Nothing is drawn until the painting is here.
 */
export const HeroBanner = memo(function HeroBanner({ hero, ink, width, height }: { hero: ArtHero; ink: ArtInk; width: number; height: number }) {
  const uri = useArt(hero, ink);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (!uri) return null;
  return (
    <Animated.View entering={FadeIn.duration(220)} style={[StyleSheet.absoluteFill, { width, height }]} pointerEvents="none">
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id={`g${id}`} x1={0} y1={0} x2={0} y2={height} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor={colors.bg} stopOpacity={0.12} />
            <Stop offset={0.34} stopColor={colors.bg} stopOpacity={0.12} />
            <Stop offset={0.72} stopColor={colors.bg} stopOpacity={0.84} />
            <Stop offset={0.97} stopColor={colors.bg} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        {/* Square paintings: as wide as the page, cut from the top, where the face is. */}
        <Image href={{ uri }} x={0} y={0} width={width} height={Math.max(width, height)} preserveAspectRatio="xMidYMin slice" />
        <Rect x={0} y={0} width={width} height={height} fill={`url(#g${id})`} />
      </Svg>
    </Animated.View>
  );
});
