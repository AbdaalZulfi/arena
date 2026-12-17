import { useEffect, useId, useMemo, type ReactNode, type Ref } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path, Polygon, Rect } from 'react-native-svg';

import { INK, type Shape } from '@/src/ui/press/press';

interface Props {
  ref?: Ref<Svg>;
  /** The drawing's own size; it scales to the view. */
  box: { width: number; height: number };
  shapes: Shape[];
  style?: StyleProp<ViewStyle>;
  /** Paint the sheet behind it (a picture that's shared needs its own background). */
  sheet?: boolean;
  /** The print comes up, like ink coming through. */
  press?: boolean;
  label?: string;
  /** Only inside this polygon ("x,y x,y ..." in the box's own units): the match page cuts each hero along the role's diagonal. */
  clip?: string;
}

/**
 * Draws press shapes. The drawing itself never animates (on Android a changing SVG redraws all its
 * thousands of dots every frame): `press` fades and settles the whole print in once, as one view.
 */
export function Print({ ref, box, shapes, style, sheet, press, label, clip }: Props) {
  // Unique per print: two on one page must not share a clip (the web resolves ids page-wide).
  const clipId = `clip${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  // Keys by place: a new drawing is a new Print (the caller keys it).
  const drawn = useMemo(
    () =>
      shapes.map((s, i) =>
        s.width ? (
          <Path key={i} d={s.d} stroke={s.ink} strokeWidth={s.width} strokeLinecap="round" fill="none" />
        ) : (
          <Path key={i} d={s.d} fill={s.ink} />
        ),
      ),
    [shapes],
  );
  const svg = (
    <Svg ref={ref} width="100%" height="100%" viewBox={`0 0 ${box.width} ${box.height}`} style={press ? undefined : style} accessibilityLabel={label}>
      {sheet && <Rect x={0} y={0} width={box.width} height={box.height} fill={INK.sheet} />}
      {clip ? (
        <>
          <Defs>
            <ClipPath id={clipId}>
              <Polygon points={clip} />
            </ClipPath>
          </Defs>
          <G clipPath={`url(#${clipId})`}>{drawn}</G>
        </>
      ) : (
        drawn
      )}
    </Svg>
  );
  return press ? <PressIn style={style}>{svg}</PressIn> : svg;
}

/** The print comes up out of the sheet: from nothing and a touch small to full, eased (none with reduced motion). */
function PressIn({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const still = useReducedMotion();
  const ink = useSharedValue<number>(still ? 1 : 0);
  useEffect(() => {
    if (!still) ink.value = withTiming(1, { duration: 850, easing: Easing.out(Easing.cubic) });
  }, [ink, still]);
  // Opacity follows the dots' area, as when they grew from nothing.
  const coming = useAnimatedStyle(() => ({ opacity: ink.value * ink.value, transform: [{ scale: 0.97 + 0.03 * ink.value }] }));
  return <Animated.View style={[styles.fill, style, coming]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({ fill: { width: '100%', height: '100%' } });
