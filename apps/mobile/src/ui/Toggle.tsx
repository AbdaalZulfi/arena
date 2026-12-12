import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { colors } from '@/src/theme/tokens';

const W = 46;
const H = 28;
const KNOB = 22;
const PAD = (H - KNOB) / 2;
const TRAVEL = W - KNOB - PAD * 2;

interface Props {
  value: boolean;
  onValueChange: (next: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
}

/**
 * Our own on/off switch (PLAN.md 14): React Native's Switch draws differently on every platform and
 * badly on web, where iPhones use the app. Track and knob come from the tokens: on is a light
 * track with a dark knob, off a grey track with a muted knob. 44px touch target.
 */
export function Toggle({ value, onValueChange, accessibilityLabel, disabled }: Props) {
  const reduceMotion = useReducedMotion();
  const x = useSharedValue<number>(value ? 1 : 0);
  useEffect(() => {
    x.value = reduceMotion ? (value ? 1 : 0) : withTiming(value ? 1 : 0, { duration: 140 });
  }, [value, reduceMotion, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * TRAVEL }] }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => onValueChange(!value)}
      style={[styles.track, value ? styles.on : styles.off, disabled && styles.disabled]}>
      <Animated.View style={[styles.knob, value ? styles.knobOn : styles.knobOff, knob]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: W, height: H, borderRadius: H / 2, padding: PAD, justifyContent: 'center' },
  on: { backgroundColor: colors.text },
  off: { backgroundColor: colors.track },
  disabled: { opacity: 0.4 },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2 },
  knobOn: { backgroundColor: colors.bg },
  knobOff: { backgroundColor: colors.knobOff },
});
