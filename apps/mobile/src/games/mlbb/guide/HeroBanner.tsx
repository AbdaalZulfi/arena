import { memo, useId } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, Image, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { useArt, type ArtHero, type ArtInk } from '@/src/games/mlbb/heroes/useArt';
import { DIAGONAL } from '@/src/games/mlbb/screens/MatchPoster';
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

/**
 * Two heroes' paintings either side of the match page's diagonal, across the top of the page for one
 * fight, sinking into the page colour like the hero page's banner. Each half arrives with its own painting.
 */
export const FightBanner = memo(function FightBanner({ left, right, ink, width, height }: { left: ArtHero; right: ArtHero; ink: ArtInk; width: number; height: number }) {
  const a = useArt(left, ink);
  const b = useArt(right, ink);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (!a && !b) return null;
  const top = width * DIAGONAL.top;
  const bottom = width * DIAGONAL.bottom;
  // A thin strip of the page between the two, so they read as two paintings.
  const gap = 3;
  const half = Math.max(width * 0.64, height);
  return (
    <Animated.View entering={FadeIn.duration(220)} style={[StyleSheet.absoluteFill, { width, height }]} pointerEvents="none">
      <Svg width={width} height={height}>
        <Defs>
          <ClipPath id={`l${id}`}>
            <Polygon points={`0,0 ${top},0 ${bottom},${height} 0,${height}`} />
          </ClipPath>
          <ClipPath id={`r${id}`}>
            <Polygon points={`${top + gap},0 ${width},0 ${width},${height} ${bottom + gap},${height}`} />
          </ClipPath>
          <LinearGradient id={`g${id}`} x1={0} y1={0} x2={0} y2={height} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor={colors.bg} stopOpacity={0.12} />
            <Stop offset={0.4} stopColor={colors.bg} stopOpacity={0.12} />
            <Stop offset={0.74} stopColor={colors.bg} stopOpacity={0.84} />
            <Stop offset={0.97} stopColor={colors.bg} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        {!!a && <Image href={{ uri: a }} x={(top + bottom) / 4 - half / 2} y={0} width={half} height={half} preserveAspectRatio="xMidYMin slice" clipPath={`url(#l${id})`} />}
        {!!b && <Image href={{ uri: b }} x={width - (top + bottom) / 4 - half / 2} y={0} width={half} height={half} preserveAspectRatio="xMidYMin slice" clipPath={`url(#r${id})`} />}
        <Rect x={0} y={0} width={width} height={height} fill={`url(#g${id})`} />
      </Svg>
    </Animated.View>
  );
});
