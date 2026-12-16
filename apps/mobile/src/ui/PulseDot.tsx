import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { colors } from '@/src/theme/tokens';

/** The "on air" dot. Still with reduced motion. */
export function PulseDot() {
  const still = useReducedMotion();
  const o = useSharedValue<number>(1);
  useEffect(() => {
    if (!still) o.value = withRepeat(withTiming(0.3, { duration: 900 }), -1, true);
  }, [still, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.dot, style]} />;
}

const styles = StyleSheet.create({
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ok },
});
