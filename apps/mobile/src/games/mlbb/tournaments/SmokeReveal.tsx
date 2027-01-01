import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, interpolate, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import Svg, { Polygon } from 'react-native-svg';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroArt } from '@/src/games/mlbb/HeroArt';
import { matchArtInk } from '@/src/games/mlbb/heroes/useArt';
import { DIAGONAL, RoleSlice } from '@/src/games/mlbb/screens/MatchPoster';
import { colors, fonts, space } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];

interface Props {
  boot: MlbbBootstrap;
  /** Both heroes when they're picked (a tournament match); without them, the two players (a spin). */
  left?: Hero | null;
  right?: Hero | null;
  leftName: string;
  rightName: string;
  /** The round's role: its slice, there from the first frame. */
  roleName: string;
  /** The match screen's top bar, so the names sit where they do there. */
  barHeight: number;
  /** The screen under the smoke is hidden: change the page now. */
  onCovered: () => void;
  onDone: () => void;
}

// Real smoke, drawn once and shared by every cloud: the phone only moves and scales two small pictures.
const SMOKE_LIGHT = require('@/assets/fx/smoke-light.png');
const SMOKE_DARK = require('@/assets/fx/smoke-dark.png');

/** One cloud: where it rolls in from, where it settles, where it leaves to (fractions of the width
 * from the smoke's centre), its size, how far it turns over the whole reveal, and its layer. */
interface Cloud {
  from: [number, number];
  at: [number, number];
  to: [number, number];
  size: number;
  turn: [number, number];
  layer: 'back' | 'role' | 'front';
}

const CLOUDS: Cloud[] = [
  // Back: big and dark. They hold the arena shut while the fighters step in.
  { from: [-0.9, 0.05], at: [-0.28, -0.06], to: [-1.0, -0.3], size: 1.45, turn: [-20, 25], layer: 'back' },
  { from: [0.9, -0.05], at: [0.28, 0.02], to: [1.0, 0.3], size: 1.5, turn: [150, 110], layer: 'back' },
  { from: [0.1, 0.7], at: [0.0, 0.16], to: [-0.2, 0.95], size: 1.35, turn: [80, 120], layer: 'back' },
  // Role: the round's colour running through the smoke.
  { from: [-0.8, 0.25], at: [-0.26, 0.1], to: [-0.95, 0.3], size: 1.05, turn: [40, -20], layer: 'role' },
  { from: [0.8, -0.2], at: [0.3, -0.08], to: [0.95, -0.35], size: 1.1, turn: [200, 265], layer: 'role' },
  // Front: lighter smoke that swirls away first.
  { from: [-0.7, -0.15], at: [-0.2, -0.1], to: [-1.05, -0.5], size: 0.95, turn: [0, -75], layer: 'front' },
  { from: [0.7, 0.15], at: [0.22, 0.06], to: [1.05, 0.45], size: 1.0, turn: [120, 200], layer: 'front' },
  { from: [0.05, -0.45], at: [0.04, -0.04], to: [0.3, -0.9], size: 0.85, turn: [260, 190], layer: 'front' },
];

const PEAK = { back: 1, role: 0.85, front: 0.8 } as const;
const LEAVES = { back: 950, role: 850, front: 700 } as const;

/** The whole reveal, in milliseconds on one clock; by COVERED the screen under it can't be seen. */
const END = 2900;
const COVERED = 640;
/** When the two halves meet on the diagonal. */
const MEET = 1450;

/** How far a step that runs from `a` to `b` has got: 0 before, 1 after. */
function span(t: number, a: number, b: number): number {
  'worklet';
  return Math.min(1, Math.max(0, (t - a) / (b - a)));
}
/** Fast, then settling. */
function settle(x: number): number {
  'worklet';
  return 1 - Math.pow(1 - x, 3);
}
/** Gathers speed and settles again, so it never starts or stops abruptly. */
function glide(x: number): number {
  'worklet';
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** Loads the smoke ahead of time (on the Play tab), so the first reveal has it ready. */
export function SmokePreload() {
  return (
    <View pointerEvents="none" style={styles.preload} aria-hidden importantForAccessibility="no-hide-descendants">
      <Image source={SMOKE_LIGHT} style={styles.preloadImage} />
      <Image source={SMOKE_DARK} style={styles.preloadImage} />
    </View>
  );
}

/**
 * The moment a match is on (user decisions 2026-12-14/16, 2026-12-17). It starts over the screen you're
 * on: the role's slice sweeps across it and smoke rolls in. The page changes once it's covered; then the
 * match page's two halves, each with its hero's painting (or, off the dice, its player's name), slide
 * in from the sides inside the smoke and meet on the diagonal with a ring of light and a tap in the hand,
 * and the smoke clears on the match screen. No cards over it (user decision 2026-12-17: "everything is
 * there right in the screen"). One clock drives all of it and the steps overlap, so something is always
 * moving and nothing starts or stops dead. With reduced motion it isn't opened at all.
 */
export function SmokeReveal({ boot, left, right, leftName, rightName, roleName, barHeight, onCovered, onDone }: Props) {
  const { width, height } = useWindowDimensions();
  const clock = useSharedValue(0);
  const started = useRef<boolean>(false);

  const start = useCallback(() => {
    if (started.current) return;
    started.current = true;
    clock.value = withTiming(END, { duration: END, easing: Easing.linear }, (done) => {
      if (done) runOnJS(onDone)();
    });
  }, [clock, onDone]);

  const covered = useRef<boolean>(false);
  const cover = useCallback(() => {
    if (covered.current) return;
    covered.current = true;
    onCovered();
  }, [onCovered]);

  useEffect(() => {
    // Two frames after it's drawn, so drawing it doesn't eat the start of the sweep.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(start);
    });
    // Never in the way of the match: if the animation stalls (battery saver, a background tab), the
    // match opens anyway.
    const open = setTimeout(cover, 1500);
    const safety = setTimeout(onDone, 5000);
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
      clearTimeout(open);
      clearTimeout(safety);
    };
  }, [cover, onDone, start]);

  useAnimatedReaction(
    () => clock.value >= COVERED,
    (now, before) => {
      if (now && before === false) runOnJS(cover)();
    },
  );
  const hit = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
  }, []);
  useAnimatedReaction(
    () => clock.value >= MEET,
    (landed, before) => {
      if (landed && before === false) runOnJS(hit)();
    },
  );

  const rootStyle = useAnimatedStyle(() => ({ opacity: 1 - glide(span(clock.value, 2450, END)) }));
  const coverStyle = useAnimatedStyle(() => ({ opacity: glide(span(clock.value, 60, COVERED - 20)) }));
  const sliceStyle = useAnimatedStyle(() => ({ transform: [{ translateX: (settle(span(clock.value, 0, 750)) - 1) * width * 0.7 }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: 1 - glide(span(clock.value, 250, 1500)) }));
  const leftStyle = useAnimatedStyle(() => ({ transform: [{ translateX: (glide(span(clock.value, 700, MEET)) - 1) * width }] }));
  const rightStyle = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - glide(span(clock.value, 700, MEET))) * width }] }));
  const burstStyle = useAnimatedStyle(() => {
    const x = span(clock.value, MEET - 40, MEET + 800);
    return { opacity: interpolate(x, [0, 0.12, 1], [0, 0.8, 0]), transform: [{ scale: 0.4 + 2.2 * settle(x) }] };
  });

  const role = boot.roles.find((r) => r.name === roleName);
  const fill = roleFill(roleName, role?.color);
  const heroesIn = !!left && !!right;
  // The diagonal (DIAGONAL), as on the match page.
  const top = width * DIAGONAL.top;
  const bottom = width * DIAGONAL.bottom;
  const leftShape = `0,0 ${top},0 ${bottom},${height} 0,${height}`;
  const rightShape = `${top},0 ${width},0 ${width},${height} ${bottom},${height}`;
  // Each painting: a big square in the middle of its half, cut along the diagonal.
  const art = Math.round(Math.min(height * 0.62, width * 0.95));
  const artTop = Math.round((height - art) / 2);
  const artLeft = (cx: number) => Math.round(cx - art / 2);
  const local = (shape: string, x: number) =>
    shape.split(' ').map((pt) => { const [px, py] = pt.split(',').map(Number); return `${Math.round(px! - x)},${Math.round(py! - artTop)}`; }).join(' ');
  const half = (side: 'left' | 'right') => {
    const hero = side === 'left' ? left : right;
    const name = side === 'left' ? leftName : rightName;
    const shape = side === 'left' ? leftShape : rightShape;
    const x = artLeft(side === 'left' ? width * 0.27 : width * 0.73);
    return (
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, side === 'left' ? leftStyle : rightStyle]}>
        <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
          <Polygon points={shape} fill={colors.bg} />
          {side === 'left' && <Polygon points={shape} fill={fill} fillOpacity={0.24} />}
        </Svg>
        {hero?.hasArt && (
          <HeroArt framed hero={hero} ink={matchArtInk(boot.artStyle)} width={art} height={art} centerY={0.5} hold={0.35} opacity={matchArtInk(boot.artStyle) ? 0.9 : 1} clip={local(shape, x)} style={{ position: 'absolute', left: x, top: artTop }} />
        )}
        <Text fixed numberOfLines={1} style={[styles.name, { top: barHeight + space.md }, side === 'left' ? { left: space.edge } : { right: space.edge, textAlign: 'right' }]}>
          {name}
        </Text>
      </Animated.View>
    );
  };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, rootStyle]} accessible accessibilityLiveRegion="polite"
      accessibilityLabel={heroesIn ? `${leftName} plays ${left!.name}, ${rightName} plays ${right!.name}. The match is on.` : `${leftName} versus ${rightName}, ${roleName} round.`}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.cover, coverStyle]} />
      <Animated.View style={[StyleSheet.absoluteFill, sliceStyle]}>
        <RoleSlice fill={fill} width={width} height={height} />
        <Animated.View style={[StyleSheet.absoluteFill, glowStyle]}>
          <RoleSlice fill={fill} width={width} height={height} opacity={0.5} />
        </Animated.View>
      </Animated.View>

      {CLOUDS.filter((c) => c.layer === 'back').map((c, i) => (
        <CloudPuff key={`b${i}`} cloud={c} clock={clock} width={Math.min(width, 520)} cx={width / 2} cy={height / 2} />
      ))}
      {half('left')}
      {half('right')}
      <View pointerEvents="none" style={[styles.meet, { left: (top + bottom) / 2 - 55, top: height / 2 - 55 }]}>
        <Animated.View style={[styles.ring, { borderColor: fill }, burstStyle]} />
      </View>
      {CLOUDS.filter((c) => c.layer !== 'back').map((c, i) => (
        <CloudPuff key={`f${i}`} cloud={c} clock={clock} width={Math.min(width, 520)} cx={width / 2} cy={height / 2} tint={c.layer === 'role' ? fill : undefined} />
      ))}
    </Animated.View>
  );
}

function CloudPuff({ cloud: c, clock, width, cx, cy, tint }: {
  cloud: Cloud;
  clock: SharedValue<number>;
  width: number;
  cx: number;
  cy: number;
  tint?: string;
}) {
  const d = Math.round(width * c.size);
  const peak = PEAK[c.layer];
  const leaves = LEAVES[c.layer];
  const style = useAnimatedStyle(() => {
    const t = clock.value;
    const come = settle(span(t, 60, 1100));
    const go = glide(span(t, leaves, leaves + 1750));
    const x = c.from[0] + (c.at[0] - c.from[0]) * come + (c.to[0] - c.at[0]) * go;
    const y = c.from[1] + (c.at[1] - c.from[1]) * come + (c.to[1] - c.at[1]) * go;
    return {
      opacity: peak * glide(span(t, 60, 560)) * (1 - glide(span(t, leaves, leaves + 1500))),
      transform: [
        { translateX: x * width },
        { translateY: y * width },
        { rotate: `${c.turn[0] + (c.turn[1] - c.turn[0]) * (t / END)}deg` },
        { scale: 0.85 + 0.25 * come + 0.45 * go },
      ],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.puff, { width: d, height: d, left: cx - d / 2, top: cy - d / 2 }, style]}>
      <Image source={c.layer === 'back' ? SMOKE_DARK : SMOKE_LIGHT} tintColor={tint} style={StyleSheet.absoluteFill} contentFit="fill" transition={0} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { zIndex: 10, overflow: 'hidden' },
  cover: { backgroundColor: colors.bg },
  name: { position: 'absolute', maxWidth: '46%', fontFamily: fonts.display, fontSize: 38, lineHeight: 40, color: colors.text },
  meet: { position: 'absolute', width: 110, height: 110, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 110, height: 110, borderRadius: 55, borderWidth: 4 },
  puff: { position: 'absolute' },
  preload: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' },
  preloadImage: { width: 1, height: 1 },
});
