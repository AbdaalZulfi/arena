import { memo, useId } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { ClipPath, Defs, G, Image, Mask, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';

import Animated, { FadeIn } from 'react-native-reanimated';

import { useArt, type ArtHero, type ArtInk } from '@/src/games/mlbb/heroes/useArt';

interface Props {
  /** The hero (its painting's version comes with it); null or one without a painting draws the fallback. */
  hero: ArtHero | null | undefined;
  /** The version with its ink printed on it (the match page's "C"); none for the painting as it is. */
  ink?: ArtInk;
  /** The version framed for a half of a match: every hero's face in the same place (FACE_AT). */
  framed?: boolean;
  width: number;
  height: number;
  /** Only inside this polygon ("x,y x,y ...", in the box's own px): the match page cuts along the role's diagonal. */
  clip?: string;
  /** Where the painting's centre sits in the box, as fractions (it fades out towards every edge). */
  centerX?: number;
  centerY?: number;
  /** How far the painting stays at full strength before it starts to fade, 0 to 1 of the reach. */
  hold?: number;
  opacity?: number;
  style?: StyleProp<ViewStyle>;
  /** Shown while there's no painting (loading, a guest, a hero without one). */
  fallback?: React.ReactNode;
}

/**
 * A hero's 500 px painting in full colour, filling a box like a photo and fading into the page at its
 * edges (user decision 2026-12-17: "the faded one, fading on the edges"). Optionally cut to a polygon.
 */
export const HeroArt = memo(function HeroArt({ hero, ink = null, framed = false, width, height, clip, centerX = 0.5, centerY = 0.42, hold = 0.45, opacity = 1, style, fallback }: Props) {
  const uri = useArt(hero, ink, framed);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (!uri) return fallback ? <>{fallback}</> : null;
  const side = Math.max(width, height);
  return (
    // Fades in once when it arrives; nothing stands in for it before.
    <Animated.View entering={FadeIn.duration(220)} style={[styles.root, { width, height }, style]} pointerEvents="none">
      <Svg width={width} height={height}>
        <Defs>
          {/* An ellipse as big as the box: the painting is gone at every edge, never cut off in a line. */}
          <RadialGradient id={`f${id}`} cx={width / 2} cy={height / 2} rx={width / 2} ry={height / 2} gradientUnits="userSpaceOnUse">
            <Stop offset={hold} stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset={1} stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
          <Mask id={`m${id}`} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
            <Rect x={0} y={0} width={width} height={height} fill={`url(#f${id})`} />
          </Mask>
          {clip ? (
            <ClipPath id={`c${id}`}>
              <Polygon points={clip} />
            </ClipPath>
          ) : null}
        </Defs>
        <G clipPath={clip ? `url(#c${id})` : undefined}>
          <Image
            href={{ uri }}
            x={width * centerX - side / 2}
            y={(height - side) * centerY}
            width={side}
            height={side}
            preserveAspectRatio="xMidYMid slice"
            opacity={opacity}
            mask={`url(#m${id})`}
          />
        </G>
      </Svg>
    </Animated.View>
  );
});

const styles = StyleSheet.create({ root: { overflow: 'hidden' } });
