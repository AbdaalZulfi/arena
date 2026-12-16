import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, interpolate, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { ProfileAvatar } from '@/src/games/mlbb/faces';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { MatchPoster, RoleSlice } from '@/src/games/mlbb/screens/MatchPoster';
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
  leftId: number;
  rightId: number;
  leagueId: number;
  /** The round's role: its slice and the poster, there from the first frame. */
  roleName: string;
  matchNo: number;
  title?: string | null;
  stage?: string | null;
  /** The match screen's bar and bottom button, so the poster sits exactly where it does there. */
  barHeight: number;
  bottomHeight: number;
  compact: boolean;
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

/** Loads the smoke ahead of time (on the wheel), so the first reveal has it ready. */
export function SmokePreload() {
  return (
    <View pointerEvents="none" style={styles.preload} aria-hidden importantForAccessibility="no-hide-descendants">
      <Image source={SMOKE_LIGHT} style={styles.preloadImage} />
      <Image source={SMOKE_DARK} style={styles.preloadImage} />
    </View>
  );
}

/**
 * The moment a match is on (user decisions 2026-12-14/16). It starts over the screen you're on: the
 * role's slice sweeps across it and smoke rolls in. The page changes once it's covered, then the smoke
 * parts on the two fighters, VS lands with a ring of light and a tap in the hand, and it clears on the
 * match screen, laid out the same. One clock drives all of it and the steps overlap, so something is
 * always moving and nothing starts or stops dead. With reduced motion it isn't opened at all.
 */
export function SmokeReveal({ boot, left, right, leftName, rightName, leftId, rightId, leagueId, roleName, matchNo, title, stage, barHeight, bottomHeight, compact, onCovered, onDone }: Props) {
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
    () => clock.value >= 1720,
    (landed, before) => {
      if (landed && before === false) runOnJS(hit)();
    },
  );

  const rootStyle = useAnimatedStyle(() => ({ opacity: 1 - glide(span(clock.value, 2450, END)) }));
  const coverStyle = useAnimatedStyle(() => ({ opacity: glide(span(clock.value, 60, COVERED - 20)) }));
  const sliceStyle = useAnimatedStyle(() => ({ transform: [{ translateX: (settle(span(clock.value, 0, 750)) - 1) * width * 0.7 }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: 1 - glide(span(clock.value, 250, 1500)) }));
  const posterStyle = useAnimatedStyle(() => {
    const k = settle(span(clock.value, 380, 980));
    return { opacity: k, transform: [{ translateY: (1 - k) * -18 }, { scale: 0.92 + 0.08 * k }] };
  });
  const leftStyle = useAnimatedStyle(() => {
    const k = settle(span(clock.value, 950, 1850));
    return { opacity: k, transform: [{ translateX: (k - 1) * 56 }, { scale: 0.9 + 0.1 * k }] };
  });
  const rightStyle = useAnimatedStyle(() => {
    const k = settle(span(clock.value, 950, 1850));
    return { opacity: k, transform: [{ translateX: (1 - k) * 56 }, { scale: 0.9 + 0.1 * k }] };
  });
  const vsStyle = useAnimatedStyle(() => ({
    opacity: span(clock.value, 1420, 1560),
    transform: [{ scale: 2.4 - 1.4 * settle(span(clock.value, 1420, 1860)) }],
  }));
  const burstStyle = useAnimatedStyle(() => {
    const x = span(clock.value, 1640, 2450);
    return { opacity: interpolate(x, [0, 0.12, 1], [0, 0.8, 0]), transform: [{ scale: 0.4 + 2.2 * settle(x) }] };
  });
  const captionStyle = useAnimatedStyle(() => {
    const k = settle(span(clock.value, 1650, 2250));
    return { opacity: k, transform: [{ translateY: (1 - k) * 10 }] };
  });

  const size = Math.min(150, Math.floor((width - space.edge * 2) / 2.6));
  const look = (h: Hero) => boot.roles.find((r) => r.name === h.primaryRole);
  const role = boot.roles.find((r) => r.name === roleName);
  const fill = roleFill(roleName, role?.color);
  const heroesIn = !!left && !!right;
  const poster = <MatchPoster role={roleName} look={role} matchNo={matchNo} title={title} stage={stage} />;
  const fighter = (hero: Hero | null | undefined, name: string, id: number) =>
    hero ? (
      <>
        <HeroTile name={hero.name} fill={roleFill(hero.primaryRole, look(hero)?.color)} icon={look(hero)?.icon} size={size} portraitId={hero.hasPortrait ? hero.id : null} />
        <Text fixed style={styles.hero} numberOfLines={1}>{hero.name}</Text>
        <Text variant="label" muted numberOfLines={1}>{name}</Text>
      </>
    ) : (
      <>
        <ProfileAvatar leagueId={leagueId} userId={id} name={name} size={Math.min(116, size)} />
        <Text fixed style={styles.hero} numberOfLines={1}>{name}</Text>
      </>
    );
  // The fighters' middle: below the poster, between the bar and the button, as on the match screen.
  const cy = barHeight + (height - barHeight - bottomHeight) / 2 + (compact ? 0 : 88);
  const frame = { paddingTop: barHeight, paddingBottom: bottomHeight };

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

      <View style={[styles.arena, frame]}>
        {/* Holds the poster's place; the real one is drawn last, above the smoke. */}
        {!compact && <View style={styles.hidden}>{poster}</View>}
        <View style={styles.stage}>
          <Animated.View style={[styles.fighter, leftStyle]}>{fighter(left, leftName, leftId)}</Animated.View>
          <View style={styles.mid}>
            <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: fill }, burstStyle]} />
            <Animated.View style={vsStyle}>
              <Text fixed style={styles.vs}>VS</Text>
            </Animated.View>
          </View>
          <Animated.View style={[styles.fighter, rightStyle]}>{fighter(right, rightName, rightId)}</Animated.View>
        </View>
      </View>
      <Animated.View style={[styles.caption, { bottom: bottomHeight + space.md }, captionStyle]}>
        <Text fixed style={styles.on}>{heroesIn ? 'Heroes locked. Match on.' : `${roleName} round. Fight.`}</Text>
      </Animated.View>

      {CLOUDS.map((c, i) => (
        <CloudPuff key={i} cloud={c} clock={clock} width={Math.min(width, 520)} cx={width / 2} cy={cy} tint={c.layer === 'role' ? fill : undefined} />
      ))}

      {!compact && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.arena, frame]}>
          <Animated.View style={posterStyle}>{poster}</Animated.View>
          <View style={styles.stage} />
        </View>
      )}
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
  arena: { flex: 1, justifyContent: 'center', gap: space.section * 1.5 },
  hidden: { opacity: 0 },
  // As tall as the match screen's fighter cards, so the poster sits in the same place there.
  stage: { minHeight: 225, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.edge },
  fighter: { alignItems: 'center', gap: space.xs, flex: 1 },
  hero: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.text, textAlign: 'center' },
  mid: { width: 64, alignItems: 'center', justifyContent: 'center' },
  vs: { fontFamily: fonts.display, fontSize: 56, lineHeight: 58, color: colors.text },
  ring: { position: 'absolute', width: 110, height: 110, borderRadius: 55, borderWidth: 4 },
  caption: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  on: { fontFamily: fonts.display, fontSize: 26, color: colors.textMuted, letterSpacing: 1 },
  puff: { position: 'absolute', willChange: 'transform, opacity' },
  preload: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' },
  preloadImage: { width: 1, height: 1 },
});
