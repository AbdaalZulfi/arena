import { useIsFocused } from 'expo-router';
import { Crown } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, LinearGradient, Path, Polygon, RadialGradient, Stop } from 'react-native-svg';

import type { Tournament } from '@/src/core/tournaments/api';
import type { FaceOf } from '@/src/core/tournaments/Poster';
import { colors, fonts, themeName } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** What every tower shares: the throne, its light, and the dashed lines that lead up to it. */

const AnimatedPath = Animated.createAnimatedComponent(Path);

export const THRONE_H = 186;
export const GAP = 52;
/** Every line: small dashes (user decision 2026-12-16). */
export const DASH = [3, 5] as const;
/** DASH as the prop wants it: one array, so a redrawn tower doesn't hand its lines a new one each time. */
export const DASHES: number[] = [...DASH];

/** How far the dashes run in one beat: two dash lengths, so a loop starts where the last one ended. */
const LOOP = 2 * (DASH[0] + DASH[1]);

/**
 * One clock for all the open lines of a tower. It only runs while the tower's screen is the one in
 * front (another screen over it, or another tab, stops it) and never with reduced motion.
 */
export function useFlow() {
  const still = useReducedMotion();
  const focused = useIsFocused();
  const flow = useSharedValue<number>(0);
  useEffect(() => {
    if (still || !focused) {
      cancelAnimation(flow);
      return;
    }
    // Carry on from where it stopped.
    const from = flow.value % LOOP;
    flow.value = from;
    flow.value = withRepeat(withTiming(from - LOOP, { duration: 1300, easing: Easing.linear }), -1);
    return () => cancelAnimation(flow);
  }, [still, focused, flow]);
  return { flow, still };
}

/**
 * The throne's light falling down the tower (amber once it's won), with the tower's lines drawn over it.
 * The light (and `still`, lines that never move) is one drawing that never changes; the moving lines
 * (`children`) are a see-through drawing of their own on top, so the dashes running don't redraw the
 * whole tower's gradients every frame.
 */
export function Sky({ width: W, height, won, still, children }: { width: number; height: number; won: boolean; still?: ReactNode; children: ReactNode }) {
  return (
    <>
      <Light width={W} height={height} won={won}>{still}</Light>
      <Svg style={StyleSheet.absoluteFill} width={W} height={height} pointerEvents="none">
        {children}
      </Svg>
    </>
  );
}

function Light({ width: W, height, won, children }: { width: number; height: number; won: boolean; children?: ReactNode }) {
  const light = won ? colors.winner : '#FFFFFF';
  return (
    <Svg style={StyleSheet.absoluteFill} width={W} height={height} pointerEvents="none">
      <Defs>
        <RadialGradient id="throne" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={light} stopOpacity={won ? 0.5 : themeName === 'light' ? 1 : 0.2} />
          <Stop offset="1" stopColor={light} stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={light} stopOpacity={won ? 0.22 : themeName === 'light' ? 0.9 : 0.09} />
          <Stop offset="1" stopColor={light} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Polygon points={`${W / 2 - 26},60 ${W / 2 + 26},60 ${W},${height * 0.8} 0,${height * 0.8}`} fill="url(#beam)" />
      <Ellipse cx={W / 2} cy={92} rx={W * 0.48} ry={92} fill="url(#throne)" />
      {children}
    </Svg>
  );
}

/** An empty throne, or the champion on it. */
export function Throne({ t, leagueId, nameOf, face: Face, note }: {
  t: Tournament;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  face?: FaceOf;
  /** One line under "Who takes it?". */
  note?: string;
}) {
  const champion = t.championUserId;
  return (
    <View style={styles.throne} accessible accessibilityLabel={champion ? `${nameOf(champion)} is the champion` : `The winner takes ${t.title}.${note ? ` ${note}` : ''}`}>
      {champion ? (
        <>
          <Text fixed style={styles.crown}>♛</Text>
          {Face && <View style={styles.face}><Face leagueId={leagueId} userId={champion} name={nameOf(champion)} size={88} /></View>}
          <Text fixed style={styles.champion} numberOfLines={1}>{nameOf(champion)}</Text>
        </>
      ) : (
        <>
          <Crown size={72} strokeWidth={1} color={colors.text} />
          <Text fixed style={styles.waiting}>Who takes it?</Text>
          {note && <Text variant="small" muted>{note}</Text>}
        </>
      )}
    </View>
  );
}

/** Small dashes running up the line. */
export function Flowing({ d, flow, color, width }: { d: string; flow: SharedValue<number>; color: string; width: number }) {
  const props = useAnimatedProps(() => ({ strokeDashoffset: flow.value }));
  return <AnimatedPath d={d} fill="none" stroke={color} strokeWidth={width} strokeDasharray={DASHES} animatedProps={props} />;
}

/** A winner's way up: amber dashes over a faint glow, lit rung after rung when the tower opens (delay null: at once). */
export function WonLine({ d, flow, delay }: { d: string; flow: SharedValue<number>; delay: number | null }) {
  const lit = useSharedValue<number>(delay === null ? 1 : 0);
  useEffect(() => {
    lit.value = delay === null ? 1 : withDelay(delay, withTiming(1, { duration: 350 }));
  }, [delay, lit]);
  const dashes = useAnimatedProps(() => ({ strokeDashoffset: flow.value, strokeOpacity: lit.value }));
  const glow = useAnimatedProps(() => ({ strokeOpacity: lit.value * 0.16 }));
  return (
    <>
      <AnimatedPath d={d} fill="none" stroke={colors.winner} strokeWidth={8} strokeLinecap="round" animatedProps={glow} />
      <AnimatedPath d={d} fill="none" stroke={colors.winner} strokeWidth={2.5} strokeDasharray={DASHES} animatedProps={dashes} />
    </>
  );
}

const styles = StyleSheet.create({
  throne: { height: THRONE_H, alignItems: 'center', justifyContent: 'center' },
  crown: { color: colors.winner, fontFamily: fonts.bold, fontSize: 34, lineHeight: 34, marginBottom: -4 },
  face: { borderRadius: 50, borderWidth: 4, borderColor: colors.winner, backgroundColor: colors.bg },
  champion: { fontFamily: fonts.display, fontSize: 46, lineHeight: 48, letterSpacing: 0.6, color: colors.winner },
  waiting: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, letterSpacing: 0.6, color: colors.text },
});
