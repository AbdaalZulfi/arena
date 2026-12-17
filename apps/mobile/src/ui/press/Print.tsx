import { useEffect, useId, useMemo, type Ref } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path, Polygon, Rect } from 'react-native-svg';

import { INK, type Shape } from '@/src/ui/press/press';

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface Props {
  ref?: Ref<Svg>;
  /** The drawing's own size; it scales to the view. */
  box: { width: number; height: number };
  shapes: Shape[];
  style?: StyleProp<ViewStyle>;
  /** Paint the sheet behind it (a picture that's shared needs its own background). */
  sheet?: boolean;
  /** Dots grow from nothing, like ink coming through. */
  press?: boolean;
  label?: string;
  /** Only inside this polygon ("x,y x,y ..." in the box's own units): the match page cuts each hero along the role's diagonal. */
  clip?: string;
}

/** Draws press shapes. */
export function Print({ ref, box, shapes, style, sheet, press, label, clip }: Props) {
  const still = useReducedMotion();
  // Unique per print: two on one page must not share a clip (the web resolves ids page-wide).
  const clipId = `clip${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const ink = useSharedValue<number>(press && !still ? 0 : 1);
  useEffect(() => {
    ink.value = withTiming(1, { duration: 850, easing: Easing.out(Easing.cubic) });
  }, [ink]);
  // Keys by place: a new drawing is a new Print (the caller keys it).
  const drawn = useMemo(
    () =>
      shapes.map((s, i) =>
        s.width && press ? <Dot key={i} shape={s} ink={ink} /> : s.width ? (
          <Path key={i} d={s.d} stroke={s.ink} strokeWidth={s.width} strokeLinecap="round" fill="none" />
        ) : (
          <Path key={i} d={s.d} fill={s.ink} />
        ),
      ),
    [shapes, press, ink],
  );
  return (
    <Svg ref={ref} width="100%" height="100%" viewBox={`0 0 ${box.width} ${box.height}`} style={style} accessibilityLabel={label}>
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
}

function Dot({ shape, ink }: { shape: Shape; ink: SharedValue<number> }) {
  const width = shape.width!;
  const props = useAnimatedProps(() => ({ strokeWidth: width * ink.value }));
  return <AnimatedPath d={shape.d} stroke={shape.ink} strokeLinecap="round" fill="none" animatedProps={props} />;
}
