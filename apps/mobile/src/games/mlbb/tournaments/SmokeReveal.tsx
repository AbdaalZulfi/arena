import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, interpolate, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { colors, fonts, space } from '@/src/theme/tokens';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { ProfileAvatar } from '@/src/games/mlbb/faces';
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
  /** The round's role, shown as a badge over VS. */
  roleName: string;
  onDone: () => void;
}

// Puffs: where each starts (fraction of the width from the centre) and which way it drifts.
const PUFFS = [
  { x: -0.32, y: -0.1, dx: -1.1, dy: -0.5, r: 0.42 },
  { x: 0.3, y: -0.14, dx: 1.1, dy: -0.6, r: 0.44 },
  { x: -0.18, y: 0.16, dx: -0.8, dy: 0.9, r: 0.38 },
  { x: 0.2, y: 0.18, dx: 0.9, dy: 0.8, r: 0.4 },
  { x: 0, y: -0.02, dx: 0.1, dy: -1.2, r: 0.5 },
  { x: -0.42, y: 0.04, dx: -1.3, dy: 0.1, r: 0.34 },
  { x: 0.44, y: 0.02, dx: 1.3, dy: 0.15, r: 0.34 },
  { x: 0.04, y: 0.26, dx: 0.05, dy: 1.2, r: 0.36 },
];

/**
 * The moment both heroes are in (user decision 2026-12-14): smoke covers the arena, clears outwards,
 * and the two heroes stand there with VS slamming in; then the match screen. Reduced motion: skipped.
 */
export function SmokeReveal({ boot, left, right, leftName, rightName, leftId, rightId, leagueId, roleName, onDone }: Props) {
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const smoke = useSharedValue(0); // 0 covered, 1 cleared
  const heroes = useSharedValue(0);
  const vs = useSharedValue(0);
  const out = useSharedValue(1);

  useEffect(() => {
    if (reduce) {
      onDone();
      return;
    }
    smoke.value = withDelay(350, withTiming(1, { duration: 1500, easing: Easing.out(Easing.cubic) }));
    heroes.value = withDelay(650, withTiming(1, { duration: 700, easing: Easing.out(Easing.back(1.6)) }));
    vs.value = withDelay(1250, withTiming(1, { duration: 380, easing: Easing.out(Easing.exp) }));
    out.value = withDelay(2700, withTiming(0, { duration: 350 }, (finished) => {
      if (finished) runOnJS(onDone)();
    }));
  }, [reduce, onDone, smoke, heroes, vs, out]);

  const root = useAnimatedStyle(() => ({ opacity: out.value }));
  const leftStyle = useAnimatedStyle(() => ({
    opacity: heroes.value,
    transform: [{ translateX: interpolate(heroes.value, [0, 1], [-60, 0]) }, { scale: interpolate(heroes.value, [0, 1], [0.8, 1]) }],
  }));
  const rightStyle = useAnimatedStyle(() => ({
    opacity: heroes.value,
    transform: [{ translateX: interpolate(heroes.value, [0, 1], [60, 0]) }, { scale: interpolate(heroes.value, [0, 1], [0.8, 1]) }],
  }));
  const vsStyle = useAnimatedStyle(() => ({ opacity: vs.value, transform: [{ scale: interpolate(vs.value, [0, 1], [3, 1]) }] }));
  const captionStyle = useAnimatedStyle(() => ({ opacity: interpolate(vs.value, [0.6, 1], [0, 1], 'clamp') }));

  if (reduce) return null;
  const size = Math.min(150, Math.floor((width - space.edge * 2) / 2.6));
  const look = (h: Hero) => boot.roles.find((r) => r.name === h.primaryRole);
  const role = boot.roles.find((r) => r.name === roleName);
  const fill = roleFill(roleName, role?.color);
  const RoleIcon = roleIcon(role?.icon);
  const heroesIn = !!left && !!right;
  const fighter = (hero: Hero | null | undefined, name: string, id: number) =>
    hero ? (
      <>
        <HeroTile name={hero.name} fill={roleFill(hero.primaryRole, look(hero)?.color)} icon={look(hero)?.icon} size={size} portraitId={hero.hasPortrait ? hero.id : null} />
        <Text fixed style={styles.hero} numberOfLines={1}>{hero.name}</Text>
        <Text variant="label" muted numberOfLines={1}>{name}</Text>
      </>
    ) : (
      <>
        <View style={styles.faceRing}>
          <ProfileAvatar leagueId={leagueId} userId={id} name={name} size={Math.min(120, size)} />
        </View>
        <Text fixed style={styles.hero} numberOfLines={1}>{name}</Text>
      </>
    );

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, root]} accessible accessibilityLiveRegion="polite"
      accessibilityLabel={heroesIn ? `${leftName} plays ${left!.name}, ${rightName} plays ${right!.name}. The match is on.` : `${leftName} versus ${rightName}, ${roleName} round.`}>
      <View style={styles.stage}>
        <Animated.View style={[styles.fighter, leftStyle]}>{fighter(left, leftName, leftId)}</Animated.View>
        <Animated.View style={[styles.mid, vsStyle]}>
          <View style={[styles.role, { backgroundColor: fill }]}>
            <RoleIcon size={22} strokeWidth={2.25} color="#FFFFFF" />
          </View>
          <Text fixed style={styles.vs}>VS</Text>
        </Animated.View>
        <Animated.View style={[styles.fighter, rightStyle]}>{fighter(right, rightName, rightId)}</Animated.View>
      </View>
      <Animated.View style={[styles.caption, captionStyle]}>
        <Text fixed style={styles.on}>{heroesIn ? 'Heroes locked. Match on.' : `${roleName} round. Fight.`}</Text>
      </Animated.View>
      {PUFFS.map((p, i) => (
        <Puff key={i} puff={p} progress={smoke} width={width} height={height} />
      ))}
    </Animated.View>
  );
}

function Puff({ puff, progress, width, height }: { puff: (typeof PUFFS)[number]; progress: SharedValue<number>; width: number; height: number }) {
  const d = Math.round(width * puff.r * 2.2);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.7, 1], [1, 0.35, 0]),
    transform: [
      { translateX: puff.dx * width * 0.55 * progress.value },
      { translateY: puff.dy * width * 0.45 * progress.value },
      { scale: 1 + progress.value * 0.9 },
    ],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.puff, { width: d, height: d, left: width / 2 + puff.x * width - d / 2, top: height / 2 + puff.y * width - d / 2 }, style]}>
      <Svg width={d} height={d}>
        <Defs>
          <RadialGradient id="smoke" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#CBD5E1" stopOpacity="0.95" />
            <Stop offset="0.55" stopColor="#94A3B8" stopOpacity="0.7" />
            <Stop offset="1" stopColor="#475569" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={d / 2} cy={d / 2} r={d / 2} fill="url(#smoke)" />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', zIndex: 10, overflow: 'hidden' },
  stage: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, paddingHorizontal: space.edge },
  fighter: { alignItems: 'center', gap: space.xs, flex: 1 },
  hero: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.text, textAlign: 'center' },
  mid: { alignItems: 'center', gap: space.xs },
  role: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  faceRing: { padding: 4, borderRadius: 80, borderWidth: 3, borderColor: colors.border },
  vs: { fontFamily: fonts.display, fontSize: 56, lineHeight: 58, color: colors.text },
  caption: { marginTop: space.section * 1.5 },
  on: { fontFamily: fonts.display, fontSize: 26, color: colors.textMuted, letterSpacing: 1 },
  puff: { position: 'absolute' },
});
