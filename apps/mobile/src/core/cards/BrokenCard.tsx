import * as Haptics from 'expo-haptics';
import { type ReactNode, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { CARD_RATIO } from '@/src/core/cards/PowerCard';

/** The stage's own dark: the halves are cut straight, and the torn edge is painted over the cut in it. */
const DARK = '#03050A';
/** The tear, top to bottom: how far down the card, and how far off its middle (both as a part of its size). */
const TEAR: [number, number][] = [
  [0, 0.012], [0.07, -0.03], [0.15, 0.022], [0.24, -0.018], [0.31, 0.034], [0.42, -0.026], [0.5, 0.01],
  [0.58, -0.034], [0.67, 0.026], [0.76, -0.014], [0.85, 0.03], [0.93, -0.024], [1, 0.008],
];
/** How far either half reaches past the middle, so the whole tear fits in it. */
const REACH = 0.04;

/**
 * A card a defence stopped (owner 2026-12-18: "a crack in the middle, and then the card is ripped", for
 * every kind of defence): it stands whole for a moment, a crack runs down its middle, then it snaps into
 * two torn halves that fall apart and go dim. The face is drawn twice, a half each. broke: 0 to 1 as it
 * comes apart, for whatever stands around it (the light behind the card goes out).
 */
export function BrokenCard({ width, at = 850, broke, children }: {
  width: number;
  /** How long it stands whole first, in ms. */
  at?: number;
  broke?: SharedValue<number>;
  children: ReactNode;
}) {
  const height = width * CARD_RATIO;
  const reduced = useReducedMotion();
  const crack = useSharedValue<number>(0);
  const shake = useSharedValue<number>(0);
  const flash = useSharedValue<number>(0);
  const own = useSharedValue<number>(0);
  const split = broke ?? own;

  useEffect(() => {
    if (reduced) {
      // No crack, no snap: it's simply in two.
      crack.value = 1;
      split.value = withDelay(at, withTiming(1, { duration: 200 }));
      return;
    }
    const snap = at + 320;
    crack.value = withDelay(at, withTiming(1, { duration: 260, easing: Easing.in(Easing.quad) }));
    shake.value = withDelay(at, withSequence(
      withTiming(1, { duration: 50 }), withTiming(-1, { duration: 60 }), withTiming(0.7, { duration: 60 }),
      withTiming(-0.5, { duration: 60 }), withTiming(0, { duration: 60 }),
    ));
    flash.value = withDelay(snap, withSequence(withTiming(0.85, { duration: 40 }), withTiming(0, { duration: 320, easing: Easing.out(Easing.quad) })));
    split.value = withDelay(snap, withSpring(1, { damping: 11, stiffness: 120, mass: 0.8 }));
    const t = setTimeout(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
    }, snap);
    return () => clearTimeout(t);
  }, [at, reduced, crack, shake, flash, split]);

  const tear = useMemo(() => {
    const line = TEAR.map(([y, x]) => `${(width * (0.5 + x)).toFixed(1)} ${(height * y).toFixed(1)}`).join('L');
    const right = (width * (0.5 + REACH) + 1).toFixed(1);
    const left = (width * (0.5 - REACH) - 1).toFixed(1);
    return {
      line: `M${line}`,
      // What's torn off each half: everything past the tear, up to where the half is cut.
      offLeft: `M${line}L${right} ${height}L${right} 0Z`,
      offRight: `M${line}L${left} ${height}L${left} 0Z`,
    };
  }, [width, height]);

  const half = width * (0.5 + REACH);
  const wholeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.value * 4 }, { scale: 1 - 0.17 * Math.min(1, split.value) }],
  }));
  const leftStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -width * 0.09 * split.value }, { translateY: height * 0.01 * split.value }, { rotate: `${-5 * split.value}deg` }],
  }));
  const rightStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: width * 0.09 * split.value }, { translateY: height * 0.045 * split.value }, { rotate: `${6 * split.value}deg` }],
  }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: 0.45 * Math.min(1, Math.max(0, split.value)) }));
  // The torn edges are there the moment it snaps; the crack is there until then.
  const tornStyle = useAnimatedStyle(() => ({ opacity: split.value > 0.001 ? 1 : 0 }));
  const crackStyle = useAnimatedStyle(() => ({ height: height * crack.value, opacity: split.value > 0.001 ? 0 : 1 }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));

  return (
    <Animated.View style={[{ width, height }, wholeStyle]}>
      <Animated.View style={[styles.half, { left: 0, width: half, height }, leftStyle]}>
        <View style={{ width, height }}>{children}</View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, dimStyle]} />
        <Animated.View pointerEvents="none" style={[styles.over, tornStyle]}>
          <Svg width={width} height={height}>
            <Path d={tear.offLeft} fill={DARK} />
          </Svg>
        </Animated.View>
      </Animated.View>
      {/* The same face again: one reading of it is enough. */}
      <Animated.View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.half, { left: width - half, width: half, height }, rightStyle]}>
        <View style={[styles.over, { left: half - width, width, height }]}>
          {children}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, dimStyle]} />
          <Animated.View pointerEvents="none" style={[styles.over, tornStyle]}>
            <Svg width={width} height={height}>
              <Path d={tear.offRight} fill={DARK} />
            </Svg>
          </Animated.View>
        </View>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.over, styles.clip, { width }, crackStyle]}>
        <Svg width={width} height={height}>
          <Path d={tear.line} stroke={DARK} strokeWidth={5} strokeLinejoin="round" fill="none" />
          <Path d={tear.line} stroke="#FFFFFF" strokeWidth={1.5} strokeLinejoin="round" fill="none" />
        </Svg>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, { borderRadius: width * 0.04 }, flashStyle]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  half: { position: 'absolute', top: 0, overflow: 'hidden' },
  over: { position: 'absolute', left: 0, top: 0 },
  clip: { overflow: 'hidden' },
  dim: { backgroundColor: DARK },
  flash: { backgroundColor: '#FFFFFF' },
});
