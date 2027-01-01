import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { CARD_RATIO } from '@/src/core/cards/PowerCard';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { RoleSlice } from '@/src/games/mlbb/screens/MatchPoster';
import { FlipCard } from '@/src/games/mlbb/tournaments/FlipCard';
import { colors } from '@/src/theme/tokens';

type Hero = MlbbBootstrap['heroes'][number];

/** The reveal, in milliseconds: the page under it is hidden, the cards turn over, they go, it's over. */
const COVERED = 320;
const TURN = 850;
const GO = 2300;
const END = 2800;

/**
 * Both heroes are in (owner 2027-01-01, instead of the smoke on this page): the two cards come in face down
 * from either side, turn over at the same moment, and grow into the match, which has changed under them.
 * With reduced motion it isn't opened at all.
 */
export function CardReveal({ left, right, colorOf, roleFill, onCovered, onDone }: {
  left: Hero;
  right: Hero;
  colorOf: (hero: Hero) => string | null | undefined;
  /** The round's role colour. */
  roleFill: string;
  onCovered: () => void;
  onDone: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const cardW = Math.min(width * 0.42, height * 0.3, 280);
  const page = useSharedValue<number>(0);
  const near = useSharedValue<number>(0);
  const up = useSharedValue<number>(0);
  const go = useSharedValue<number>(0);
  const done = useRef({ onCovered, onDone });
  done.current = { onCovered, onDone };

  useEffect(() => {
    page.value = withTiming(1, { duration: COVERED - 60 });
    near.value = withDelay(120, withTiming(1, { duration: 560, easing: Easing.bezier(0.2, 0.8, 0.3, 1) }));
    up.value = withDelay(TURN, withTiming(1, { duration: 480, easing: Easing.inOut(Easing.cubic) }));
    go.value = withDelay(GO, withTiming(1, { duration: END - GO - 40, easing: Easing.in(Easing.quad) }));
    // The match never waits for the animation: these run also when it stalls.
    const timers = [
      setTimeout(() => done.current.onCovered(), COVERED),
      setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined), TURN + 240),
      setTimeout(() => done.current.onDone(), END),
    ];
    return () => timers.forEach(clearTimeout);
    // Once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pageStyle = useAnimatedStyle(() => ({ opacity: page.value * (1 - go.value) }));
  const leftStyle = useAnimatedStyle(() => ({ opacity: 1 - go.value, transform: [{ translateX: (near.value - 1) * width * 0.6 }, { rotate: `${(near.value - 1) * 18}deg` }, { scale: 1 + go.value * 0.35 }] }));
  const rightStyle = useAnimatedStyle(() => ({ opacity: 1 - go.value, transform: [{ translateX: (1 - near.value) * width * 0.6 }, { rotate: `${(1 - near.value) * 18}deg` }, { scale: 1 + go.value * 0.35 }] }));
  const top = height * 0.45 - (cardW * CARD_RATIO) / 2;
  // In the middle of their halves on a phone; closer together on a big screen.
  const apart = Math.min(width * 0.245, cardW * 0.75);
  return (
    <View style={styles.root} accessible accessibilityLabel={`${left.name} versus ${right.name}`}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.page, pageStyle]}>
        <RoleSlice fill={roleFill} width={width} height={height} opacity={0.24} />
      </Animated.View>
      <Animated.View style={[styles.card, { top, left: width / 2 - apart - cardW / 2 }, leftStyle]}>
        <FlipCard hero={left} roleColor={colorOf(left)} width={cardW} up={up} />
      </Animated.View>
      <Animated.View style={[styles.card, { top, left: width / 2 + apart - cardW / 2 }, rightStyle]}>
        <FlipCard hero={right} roleColor={colorOf(right)} width={cardW} up={up} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, overflow: 'hidden', zIndex: 50 },
  page: { backgroundColor: colors.bg },
  card: { position: 'absolute' },
});
