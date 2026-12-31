import * as Haptics from 'expo-haptics';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { launchOver } from '@/src/core/shell/launched';
import { ClashMark, GRIP_LEFT, GRIP_RIGHT, SparkSvg, SwordSvg, clashColors } from '@/src/ui/ClashMark';
import { fonts } from '@/src/theme/tokens';

/** The launch background: the native splash's colour, whatever the theme (it fades to the app). */
const LAUNCH_BG = '#111827';
/** app.json, expo-splash-screen imageWidth. */
const SPLASH_IMAGE_WIDTH = 240;
const WORD = 'ARENA'.split('');

// Timeline (ms). The native splash shows the spark alone; the swords swing in on it and clash.
const SWING_AT = 120;
const SWING = 380;
const IMPACT = SWING_AT + SWING;
const WORD_AT = IMPACT + 260;
const LETTER_GAP = 55;
const WORD_IN = 420;
const HOLD_UNTIL = WORD_AT + LETTER_GAP * (WORD.length - 1) + WORD_IN + 220;
const EXIT = 320;
/** The swords start drawn back this far (degrees) and swing to the cross. */
const RAISED = 78;
const PARTICLES = 10;

/**
 * The launch animation, "Clash" (user decision 2026-12-12). Over the loading app: two swords swing
 * from their grips, clash on the spark, a flash and a ring go out with sparks, then "ARENA" (Bebas Neue) rises
 * letter by letter in the centre. It fades out once the app is ready (never earlier than the
 * animation ends). With Reduce Motion: the still mark and the word, then a fade.
 */
export function LaunchSplash({ ready }: { ready: boolean }) {
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  // As wide as the native splash's image (imageWidth in app.json), so its spark lines up with ours.
  const size = Math.min(SPLASH_IMAGE_WIDTH, width * 0.64);
  const [played, setPlayed] = useState<boolean>(false);
  const [gone, setGone] = useState<boolean>(false);
  const started = useRef<boolean>(false);

  const swing = useSharedValue<number>(reduceMotion ? 0 : 1);
  const swordsIn = useSharedValue<number>(reduceMotion ? 1 : 0);
  const spark = useSharedValue<number>(1);
  const ring = useSharedValue<number>(0);
  const flash = useSharedValue<number>(0);
  const burst = useSharedValue<number>(0);
  const exit = useSharedValue<number>(0);
  const letters = WORD.map(() => useSharedValue<number>(reduceMotion ? 1 : 0)); // fixed length: safe

  const start = () => {
    if (started.current) return;
    started.current = true;
    void SplashScreen.hideAsync();
    if (reduceMotion) {
      setPlayed(true);
      return;
    }
    const swingEase = Easing.in(Easing.cubic);
    swordsIn.value = withDelay(SWING_AT, withTiming(1, { duration: 140 }));
    // Swing in, then a small recoil off the clash and back.
    swing.value = withDelay(
      SWING_AT,
      withSequence(
        withTiming(0, { duration: SWING, easing: swingEase }),
        withTiming(-0.09, { duration: 90, easing: Easing.out(Easing.quad) }),
        withSpring(0, { damping: 9, stiffness: 180 }),
      ),
    );
    spark.value = withSequence(
      withTiming(0.82, { duration: IMPACT - 60, easing: Easing.inOut(Easing.quad) }),
      withTiming(2.1, { duration: 110, easing: Easing.out(Easing.cubic) }),
      withSpring(1, { damping: 10, stiffness: 140 }),
    );
    ring.value = withDelay(IMPACT - 40, withTiming(1, { duration: 620, easing: Easing.out(Easing.cubic) }));
    flash.value = withDelay(
      IMPACT - 40,
      withSequence(withTiming(1, { duration: 70 }), withTiming(0, { duration: 380, easing: Easing.out(Easing.quad) })),
    );
    burst.value = withDelay(IMPACT - 40, withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic) }));
    letters.forEach((v, i) => {
      v.value = withDelay(WORD_AT + i * LETTER_GAP, withTiming(1, { duration: WORD_IN, easing: Easing.out(Easing.cubic) }));
    });
    setTimeout(() => {
      if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
    }, IMPACT - 30);
    setTimeout(() => setPlayed(true), HOLD_UNTIL);
  };

  // Leave once both the animation and the app are done; never hang if loading stalls.
  useEffect(() => {
    if (!played || !ready) return;
    exit.value = withTiming(1, { duration: EXIT, easing: Easing.in(Easing.quad) });
    const t = setTimeout(() => {
      setGone(true);
      launchOver();
    }, EXIT + 30);
    return () => clearTimeout(t);
  }, [played, ready, exit]);
  useEffect(() => {
    const t = setTimeout(() => setPlayed(true), 6000);
    return () => clearTimeout(t);
  }, []);

  const rootStyle = useAnimatedStyle(() => ({ opacity: 1 - exit.value }));
  const stageStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + exit.value * 0.06 }] }));
  const leftStyle = useAnimatedStyle(() => ({
    opacity: swordsIn.value,
    transform: [{ rotate: `${-RAISED * swing.value}deg` }],
  }));
  const rightStyle = useAnimatedStyle(() => ({
    opacity: swordsIn.value,
    transform: [{ rotate: `${RAISED * swing.value}deg` }],
  }));
  const sparkStyle = useAnimatedStyle(() => ({ transform: [{ scale: spark.value }] }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.value === 0 ? 0 : 0.75 * (1 - ring.value),
    transform: [{ scale: 0.3 + ring.value * 2.6 }],
  }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value * 0.32 }));

  if (gone) return null;
  const sparkSize = size;
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.root, rootStyle]}
      pointerEvents={played && ready ? 'none' : 'auto'}
      onLayout={start}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, flashStyle]}>
        <Svg width={width} height={height}>
          <Defs>
            <RadialGradient id="launchFlash" cx="50%" cy="50%" r="60%">
              <Stop offset="0" stopColor={clashColors.amber} stopOpacity={1} />
              <Stop offset="1" stopColor={clashColors.amber} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={width / 2} cy={height / 2} r={Math.max(width, height) * 0.6} fill="url(#launchFlash)" />
        </Svg>
      </Animated.View>

      {/* The mark sits dead centre, like the native splash's image; the word hangs below it. */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.stage, stageStyle]}>
        <View style={{ width: size, height: size }}>
          {reduceMotion ? (
            <ClashMark size={size} ink={false} />
          ) : (
            <>
              <Animated.View style={[styles.layer, ringStyle]}>
                <Svg width={size} height={size} viewBox="0 0 100 100">
                  <Circle cx={50} cy={50} r={18} stroke={clashColors.amber} strokeWidth={1.6} fill="none" />
                </Svg>
              </Animated.View>
              <Animated.View
                style={[styles.layer, { transformOrigin: `${GRIP_RIGHT.x}% ${GRIP_RIGHT.y}%` }, rightStyle]}>
                <SwordSvg side="right" size={size} />
              </Animated.View>
              <Animated.View
                style={[styles.layer, { transformOrigin: `${GRIP_LEFT.x}% ${GRIP_LEFT.y}%` }, leftStyle]}>
                <SwordSvg side="left" size={size} />
              </Animated.View>
              {Array.from({ length: PARTICLES }, (_, i) => (
                <Particle key={i} index={i} burst={burst} size={size} />
              ))}
              <Animated.View style={[styles.layer, sparkStyle]}>
                <SparkSvg size={sparkSize} />
              </Animated.View>
            </>
          )}
        </View>
        <View
          style={[styles.word, { top: height / 2 + size * 0.42 }]}
          accessibilityRole="header"
          accessibilityLabel="Arena">
          {WORD.map((ch, i) => (
            <Letter key={i} ch={ch} progress={letters[i]!} />
          ))}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

/** A spark chip thrown out from the clash, each at its own angle and reach. */
function Particle({ index, burst, size }: { index: number; burst: SharedValue<number>; size: number }) {
  const angle = (index / PARTICLES) * Math.PI * 2 + (index % 2 ? 0.25 : -0.1);
  const reach = size * (index % 3 === 0 ? 0.62 : index % 3 === 1 ? 0.48 : 0.38);
  const len = index % 2 ? 10 : 7;
  const style = useAnimatedStyle(() => {
    const p = burst.value;
    return {
      opacity: p === 0 ? 0 : p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85,
      transform: [
        { translateX: Math.cos(angle) * reach * p },
        { translateY: Math.sin(angle) * reach * p },
        { rotate: `${angle}rad` },
        { scaleX: 1 - p * 0.6 },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.particle,
        { left: size / 2 - len / 2, top: size / 2 - 1.25, width: len, backgroundColor: index % 3 ? clashColors.amber : clashColors.amberTop },
        style,
      ]}
    />
  );
}

function Letter({ ch, progress }: { ch: string; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 22 }, { scale: 0.86 + progress.value * 0.14 }],
  }));
  return (
    <Animated.Text allowFontScaling={false} style={[styles.letter, style]}>
      {ch}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: LAUNCH_BG, zIndex: 1000, elevation: 1000 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  layer: { position: 'absolute', left: 0, top: 0 },
  particle: { position: 'absolute', height: 2.5, borderRadius: 2 },
  word: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', height: 60, gap: 9 },
  letter: { fontFamily: fonts.display, fontSize: 56, lineHeight: 60, color: '#F9FAFB' },
});
