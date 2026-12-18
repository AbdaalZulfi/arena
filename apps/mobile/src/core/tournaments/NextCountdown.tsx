import { Sparkles, Swords } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutUp, useReducedMotion } from 'react-native-reanimated';

import { colors, fonts, iconStroke, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const pad = (n: number) => String(n).padStart(2, '0');

/** Hours, minutes and seconds to go; null once it's due. */
function left(at: string, now: number): [string, string, string] | null {
  const ms = Date.parse(at) - now;
  if (!(ms > 0)) return null;
  const s = Math.floor(ms / 1000);
  return [pad(Math.floor(s / 3600)), pad(Math.floor(s / 60) % 60), pad(s % 60)];
}

/**
 * What comes next while no tournament is on (owner 2026-12-18: "give me the countdown"): a title fight or
 * a new title, and a clock ticking down to when Arena announces it (a day after the last one ended). Each
 * number that changes drops in. Nothing to press: it announces itself.
 */
export function NextCountdown({ kind, at, large }: { kind: string; at: string; large?: boolean }) {
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const clock = left(at, now);
  const fight = kind === 'fight';
  const Icon = fight ? Swords : Sparkles;
  const size = large ? 92 : 72;
  return (
    <View style={styles.card} accessible
      accessibilityLabel={`${fight ? 'Title fight' : 'New title'}. ${clock ? `Announced in ${Number(clock[0])} hours, ${Number(clock[1])} minutes` : 'Announced any moment now'}`}>
      <View style={styles.head}>
        <Icon size={22} strokeWidth={iconStroke} color={colors.text} />
        <Text fixed style={styles.kind}>{fight ? 'Title fight' : 'New title'}</Text>
      </View>
      {clock ? (
        <View style={styles.clock}>
          {(['hours', 'min', 'sec'] as const).map((unit, i) => (
            <View key={unit} style={styles.unitRow}>
              {i > 0 && <Text fixed style={[styles.colon, { fontSize: size * 0.7, lineHeight: size }]}>:</Text>}
              <View style={styles.unit}>
                <Digits value={clock[i]!} size={size} />
                <Text variant="small" muted>{unit}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text fixed style={[styles.due, { fontSize: size * 0.6, lineHeight: size * 0.66 }]}>Any moment now</Text>
      )}
      <Text variant="small" muted numberOfLines={1}>
        {fight ? 'A held title comes back. Its holder defends it.' : 'A title nobody has held yet.'}
      </Text>
    </View>
  );
}

/** Two digits; a new value drops in as the old one leaves (still with Reduce Motion). */
function Digits({ value, size }: { value: string; size: number }) {
  const still = useReducedMotion();
  return (
    <View style={[styles.digits, { height: size, width: size * 1.02 }]}>
      <Animated.View key={value} entering={still ? undefined : FadeInDown.duration(260)} exiting={still ? undefined : FadeOutUp.duration(200)}
        style={StyleSheet.absoluteFill}>
        <Text fixed style={[styles.digit, { fontSize: size, lineHeight: size }]}>{value}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.surface,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: space.lg,
    gap: space.md,
    alignItems: 'center',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  kind: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.text, letterSpacing: 0.6 },
  clock: { flexDirection: 'row', alignItems: 'flex-start' },
  unitRow: { flexDirection: 'row', alignItems: 'flex-start' },
  unit: { alignItems: 'center', gap: 2 },
  digits: { overflow: 'hidden' },
  digit: { fontFamily: fonts.display, color: colors.text, textAlign: 'center', fontVariant: ['tabular-nums'] },
  colon: { fontFamily: fonts.display, color: colors.textMuted, marginHorizontal: 2 },
  due: { fontFamily: fonts.display, color: colors.text, letterSpacing: 0.5 },
});
