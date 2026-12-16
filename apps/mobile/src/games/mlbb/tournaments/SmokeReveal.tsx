import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, interpolate, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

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
  /** The round's role: its slice and the poster, there from the first frame (as on the match screen). */
  roleName: string;
  matchNo: number;
  stage?: string | null;
  /** The match screen's bar and bottom button, so the poster sits exactly where it does there. */
  barHeight: number;
  bottomHeight: number;
  compact: boolean;
  onDone: () => void;
}

/** One cloud: where it starts (fractions of the width from the smoke's centre), where it drifts, its
 * size, how far it turns, and which layer it's in. */
interface Cloud {
  x: number;
  y: number;
  dx: number;
  dy: number;
  r: number;
  turn: number;
  layer: 'back' | 'front' | 'role';
}

const CLOUDS: Cloud[] = [
  // Back: big, dark, slow. They hold the arena shut until the fighters are in place.
  { x: -0.3, y: -0.1, dx: -0.7, dy: -0.35, r: 0.62, turn: -18, layer: 'back' },
  { x: 0.32, y: -0.06, dx: 0.75, dy: -0.4, r: 0.64, turn: 16, layer: 'back' },
  { x: -0.1, y: 0.2, dx: -0.45, dy: 0.6, r: 0.58, turn: 12, layer: 'back' },
  { x: 0.16, y: 0.22, dx: 0.5, dy: 0.62, r: 0.58, turn: -14, layer: 'back' },
  // Role: the round's colour running through the smoke.
  { x: -0.36, y: 0.08, dx: -0.9, dy: 0.18, r: 0.4, turn: 24, layer: 'role' },
  { x: 0.4, y: -0.02, dx: 0.95, dy: -0.12, r: 0.42, turn: -22, layer: 'role' },
  { x: 0.02, y: -0.18, dx: 0.12, dy: -0.85, r: 0.38, turn: 30, layer: 'role' },
  // Front: lighter wisps that swirl and break apart first.
  { x: -0.2, y: -0.16, dx: -1.15, dy: -0.75, r: 0.34, turn: -60, layer: 'front' },
  { x: 0.22, y: -0.18, dx: 1.2, dy: -0.7, r: 0.35, turn: 58, layer: 'front' },
  { x: -0.06, y: 0.0, dx: -0.35, dy: 1.15, r: 0.32, turn: 44, layer: 'front' },
  { x: 0.1, y: 0.05, dx: 0.55, dy: 1.05, r: 0.31, turn: -48, layer: 'front' },
  { x: -0.44, y: -0.02, dx: -1.4, dy: 0.2, r: 0.28, turn: -70, layer: 'front' },
  { x: 0.46, y: 0.02, dx: 1.4, dy: 0.25, r: 0.28, turn: 66, layer: 'front' },
];

const TINT = { back: ['#64748B', '#334155'], front: ['#F1F5F9', '#94A3B8'] } as const;

/**
 * The moment a match is on (user decisions 2026-12-14/16). The role's slice sweeps in bright and
 * settles, with the poster above it from the start; smoke in three layers holds the fighters, rolls
 * apart (dark clouds behind, the role's colour running through, light wisps swirling off first), and
 * VS lands with a burst of light and a tap in the hand. Then the match screen, which is laid out the
 * same, so nothing jumps. Reduced motion: skipped.
 */
export function SmokeReveal({ boot, left, right, leftName, rightName, leftId, rightId, leagueId, roleName, matchNo, stage, barHeight, bottomHeight, compact, onDone }: Props) {
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const sweep = useSharedValue(0); // the slice: 0 off the left edge, 1 in place
  const back = useSharedValue(0); // each smoke layer: 0 closed, 1 gone
  const front = useSharedValue(0);
  const fighters = useSharedValue(0);
  const vs = useSharedValue(0);
  const burst = useSharedValue(0);
  const out = useSharedValue(1);

  useEffect(() => {
    if (reduce) {
      onDone();
      return;
    }
    const hit = () => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
    };
    sweep.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.exp) });
    front.value = withDelay(650, withTiming(1, { duration: 1300, easing: Easing.out(Easing.quad) }));
    back.value = withDelay(850, withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.cubic) }));
    fighters.value = withDelay(1050, withTiming(1, { duration: 650, easing: Easing.out(Easing.back(1.4)) }));
    vs.value = withDelay(1550, withTiming(1, { duration: 260, easing: Easing.out(Easing.back(2.2)) }, (done) => {
      if (done) runOnJS(hit)();
    }));
    burst.value = withDelay(1720, withTiming(1, { duration: 650, easing: Easing.out(Easing.quad) }));
    out.value = withDelay(2950, withTiming(0, { duration: 380 }, (done) => {
      if (done) runOnJS(onDone)();
    }));
    // Never in the way of the match: if the animation stalls (battery saver, a background tab), the
    // screen under it shows anyway.
    const safety = setTimeout(onDone, 5000);
    return () => clearTimeout(safety);
  }, [reduce, onDone, sweep, front, back, fighters, vs, burst, out]);

  const rootStyle = useAnimatedStyle(() => ({ opacity: out.value }));
  const sliceStyle = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(sweep.value, [0, 1], [-width * 0.9, 0]) }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: interpolate(sweep.value, [0, 0.5, 1], [1, 0.9, 0]) }));
  const leftStyle = useAnimatedStyle(() => ({
    opacity: fighters.value,
    transform: [{ translateX: interpolate(fighters.value, [0, 1], [-70, 0]) }, { scale: interpolate(fighters.value, [0, 1], [0.82, 1]) }],
  }));
  const rightStyle = useAnimatedStyle(() => ({
    opacity: fighters.value,
    transform: [{ translateX: interpolate(fighters.value, [0, 1], [70, 0]) }, { scale: interpolate(fighters.value, [0, 1], [0.82, 1]) }],
  }));
  const vsStyle = useAnimatedStyle(() => ({
    opacity: interpolate(vs.value, [0, 0.3], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(vs.value, [0, 1], [3.2, 1]) }],
  }));
  const burstStyle = useAnimatedStyle(() => ({
    opacity: interpolate(burst.value, [0, 0.15, 1], [0, 0.9, 0]),
    transform: [{ scale: interpolate(burst.value, [0, 1], [0.35, 2.6]) }],
  }));
  const captionStyle = useAnimatedStyle(() => ({ opacity: interpolate(burst.value, [0.4, 1], [0, 1], 'clamp') }));

  if (reduce) return null;
  const size = Math.min(150, Math.floor((width - space.edge * 2) / 2.6));
  const look = (h: Hero) => boot.roles.find((r) => r.name === h.primaryRole);
  const role = boot.roles.find((r) => r.name === roleName);
  const fill = roleFill(roleName, role?.color);
  const heroesIn = !!left && !!right;
  const poster = <MatchPoster role={roleName} look={role} matchNo={matchNo} stage={stage} />;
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
        <CloudPuff key={i} cloud={c} progress={c.layer === 'front' ? front : back} width={width} cy={cy} tint={c.layer === 'role' ? [fill, fill] : TINT[c.layer]} id={`smoke-${c.layer === 'role' ? fill.slice(1) : c.layer}`} />
      ))}

      {!compact && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.arena, frame]}>
          {poster}
          <View style={styles.stage} />
        </View>
      )}
    </Animated.View>
  );
}

function CloudPuff({ cloud: c, progress, width, cy, tint, id }: {
  cloud: Cloud;
  progress: SharedValue<number>;
  width: number;
  cy: number;
  tint: readonly [string, string];
  id: string;
}) {
  const d = Math.round(width * c.r * 2.1);
  const peak = c.layer === 'back' ? 0.92 : c.layer === 'role' ? 0.6 : 0.85;
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.45, 1], [peak, peak * 0.55, 0]),
    transform: [
      // A curved drift: out first, then along, so it swirls instead of sliding.
      { translateX: interpolate(progress.value, [0, 0.5, 1], [0, c.dx * 0.35, c.dx]) * width * 0.6 },
      { translateY: interpolate(progress.value, [0, 0.5, 1], [0, c.dy * 0.65, c.dy]) * width * 0.5 },
      { rotate: `${interpolate(progress.value, [0, 1], [0, c.turn])}deg` },
      { scale: interpolate(progress.value, [0, 1], [1, c.layer === 'front' ? 1.5 : 1.9]) },
    ],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.puff, { width: d, height: d, left: width / 2 + c.x * width - d / 2, top: cy + c.y * width - d / 2 }, style]}>
      <Svg width={d} height={d}>
        <Defs>
          <RadialGradient id={id} cx="46%" cy="42%" r="54%">
            <Stop offset="0" stopColor={tint[0]} stopOpacity="1" />
            <Stop offset="0.5" stopColor={tint[1]} stopOpacity="0.72" />
            <Stop offset="1" stopColor={tint[1]} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={d / 2} cy={d / 2} r={d / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.bg, zIndex: 10, overflow: 'hidden' },
  arena: { flex: 1, justifyContent: 'center', gap: space.section * 1.5 },
  hidden: { opacity: 0 },
  // As tall as the match screen's fighter cards, so the poster sits in the same place there.
  stage: { minHeight: 236, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.edge },
  fighter: { alignItems: 'center', gap: space.xs, flex: 1 },
  hero: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.text, textAlign: 'center' },
  mid: { width: 64, alignItems: 'center', justifyContent: 'center' },
  vs: { fontFamily: fonts.display, fontSize: 56, lineHeight: 58, color: colors.text },
  ring: { position: 'absolute', width: 110, height: 110, borderRadius: 55, borderWidth: 4 },
  caption: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  on: { fontFamily: fonts.display, fontSize: 26, color: colors.textMuted, letterSpacing: 1 },
  puff: { position: 'absolute' },
});
