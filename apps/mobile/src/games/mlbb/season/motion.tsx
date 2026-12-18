import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { INK } from '@/src/ui/press/press';

/**
 * The recap's motion (owner 2026-12-18: "a lot of animations in the recaps"): every page is set like a
 * poster being printed, item by item down the page. Reduce Motion shows each page as it ends up.
 */

/** When the item at index starts moving: one after another down the page. */
export const startOf = (index: number) => 140 + index * 90;

/** A value from 0 to 1, after the item's turn; 1 at once with Reduce Motion. */
function useProgress(delay: number, run: (to: number) => number): SharedValue<number> {
  const still = useReducedMotion();
  const t = useSharedValue<number>(still ? 1 : 0);
  // Started once, when it's shown: a re-render with a new run doesn't start it again.
  const how = useRef(run);
  useEffect(() => {
    if (!still) t.value = withDelay(delay, how.current(1));
  }, [t, delay, still]);
  return t;
}

const slide = (to: number) => withTiming(to, { duration: 380, easing: Easing.out(Easing.cubic) });

/** Slapped onto the sheet from the side. */
export function Slam({ index, from, style, children }: { index: number; from: number; style?: ViewStyle; children: ReactNode }) {
  const t = useProgress(startOf(index), slide);
  const moving = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ translateX: (1 - t.value) * from }] }));
  return <Animated.View style={[style, moving]}>{children}</Animated.View>;
}

const stamp = (to: number) => withSpring(to, { damping: 11, stiffness: 190, mass: 0.8 });

/** Brought down like a rubber stamp: big and tilted, then flat on the paper with a bounce (and a thud). */
export function Stamp({ index, children }: { index: number; children: ReactNode }) {
  const t = useProgress(startOf(index), stamp);
  const still = useReducedMotion();
  useEffect(() => {
    if (still || Platform.OS === 'web') return;
    const thud = setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy), startOf(index) + 140);
    return () => clearTimeout(thud);
  }, [index, still]);
  const moving = useAnimatedStyle(() => ({
    opacity: Math.min(1, t.value * 4),
    transform: [{ scale: interpolate(t.value, [0, 1], [2.2, 1]) }, { rotate: `${interpolate(t.value, [0, 1], [-9, 0])}deg` }],
  }));
  return <Animated.View style={moving}>{children}</Animated.View>;
}

const roll = (to: number) => withTiming(to, { duration: 460, easing: Easing.out(Easing.exp) });

/** A bar of ink rolled across from the left, under its words. */
export function Wipe({ index, width, height, color }: { index: number; width: number; height: number; color: string }) {
  const t = useProgress(Math.max(0, startOf(index) - 60), roll);
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: (-width / 2) * (1 - t.value) }, { scaleX: Math.max(0.001, t.value) }] }));
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width, height, backgroundColor: color }, moving]} />;
}

/** Drawn on from left to right (the strip of matches, the tally marks). */
export function Reveal({ index, width, height, duration = 900, children }: { index: number; width: number; height: number; duration?: number; children: ReactNode }) {
  const t = useProgress(startOf(index), (to) => withTiming(to, { duration, easing: Easing.inOut(Easing.cubic) }));
  const moving = useAnimatedStyle(() => ({ width: width * t.value }));
  return (
    <Animated.View style={[{ height, overflow: 'hidden' }, moving]}>
      <View style={{ width, height }}>{children}</View>
    </Animated.View>
  );
}

/** Counts up from 0 to 1 after the item's turn (for numbers ticking up); 1 at once with Reduce Motion. */
export function useCountUp(index: number, duration: number = 750): number {
  const still = useReducedMotion();
  const [p, setP] = useState<number>(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    let frame = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const x = Math.min(1, (now - start) / duration);
      setP(1 - (1 - x) ** 3);
      if (x < 1) frame = requestAnimationFrame(tick);
    };
    const wait = setTimeout(() => (frame = requestAnimationFrame(tick)), startOf(index));
    return () => {
      clearTimeout(wait);
      cancelAnimationFrame(frame);
    };
  }, [index, duration, still]);
  return p;
}

/** Every whole number in text, counted p of the way up. */
export const countIn = (text: string, p: number) => text.replace(/\d+/g, (n) => String(Math.round(Number(n) * p)));

const press = (to: number) => withTiming(to, { duration: 950, easing: Easing.out(Easing.cubic) });

/** A hero's print pressed onto the page: from a little big and faint to its place, then a slow drift. */
export function PressIn({ children }: { children: ReactNode }) {
  const t = useProgress(0, press);
  const still = useReducedMotion();
  const drift = useSharedValue<number>(0);
  useEffect(() => {
    if (!still) drift.value = withDelay(950, withRepeat(withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [drift, still]);
  const moving = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ scale: interpolate(t.value, [0, 1], [1.12, 1]) * (1 + drift.value * 0.035) }],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, moving]} pointerEvents="none">
      {children}
    </Animated.View>
  );
}

/** The page coming in from the side it was turned to. */
export function PageIn({ direction, children }: { direction: number; children: ReactNode }) {
  const t = useProgress(0, (to) => withTiming(to, { duration: 320, easing: Easing.out(Easing.cubic) }));
  const moving = useAnimatedStyle(() => ({ opacity: 0.2 + t.value * 0.8, transform: [{ translateX: (1 - t.value) * 36 * direction }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, moving]}>{children}</Animated.View>;
}

/** The bar of the page being read, filling in as you arrive on it. */
export function FillingBar({ style, on }: { style: ViewStyle; on: ViewStyle }) {
  const t = useProgress(0, (to) => withTiming(to, { duration: 520, easing: Easing.out(Easing.cubic) }));
  const moving = useAnimatedStyle(() => ({ width: `${t.value * 100}%` }));
  return (
    <View style={[style, styles.clip]}>
      <Animated.View style={[styles.fill, on, moving]} />
    </View>
  );
}

const DOTS = 40;
const burst = (to: number) => withTiming(to, { duration: 1500, easing: Easing.out(Easing.quad) });

/** Gold dust bursting from a point and falling away, for a page you won. */
export function Burst({ x, y, delay }: { x: number; y: number; delay: number }) {
  const t = useProgress(delay, burst);
  const still = useReducedMotion();
  // The same dots every time: spread by the golden angle, at distances and sizes that vary.
  const dots = useMemo(
    () =>
      Array.from({ length: DOTS }, (_, i) => ({
        angle: i * 2.39996,
        far: 70 + ((i * 37) % 11) * 17,
        size: 4 + ((i * 7) % 5) * 1.6,
        gold: i % 4 !== 0,
      })),
    [],
  );
  if (still) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {dots.map((d, i) => (
        <Dot key={i} t={t} x={x} y={y} {...d} />
      ))}
    </View>
  );
}

function Dot({ t, x, y, angle, far, size, gold }: { t: SharedValue<number>; x: number; y: number; angle: number; far: number; size: number; gold: boolean }) {
  const moving = useAnimatedStyle(() => {
    const p = t.value;
    const out = 1 - (1 - p) ** 3;
    return {
      opacity: p === 0 ? 0 : p < 0.08 ? p / 0.08 : 1 - (p - 0.08) / 0.92,
      transform: [
        { translateX: x - size / 2 + Math.cos(angle) * far * out },
        { translateY: y - size / 2 + Math.sin(angle) * far * out * 0.8 + 90 * p * p },
        { scale: 1 - p * 0.5 },
      ],
    };
  });
  return <Animated.View style={[styles.dot, { width: size, height: size, borderRadius: size / 2, backgroundColor: gold ? INK.gold : INK.paper }, moving]} />;
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  dot: { position: 'absolute', left: 0, top: 0 },
});
