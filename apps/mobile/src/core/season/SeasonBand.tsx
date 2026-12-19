import { seasonClock } from '@arena/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, fonts, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const endFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

interface Props {
  name: string;
  endsAt: string | null | undefined;
  endedAt: string | null | undefined;
  /** In the last week, who can still take it ("Arsalan needs 3 wins over Rauf to take it."). */
  race?: string | null;
  /**
   * Past its date, the season waits for any live tournament to have its champion (PLAN.md 3.6): its
   * series, played or not, across every live tournament. None live: the season closes within the minute.
   */
  overtime?: { played: number; total: number } | null;
  /** The page's side padding: the last week's banner runs edge to edge like the standings under it. */
  bleed?: number;
}

/**
 * The top of Stats for the current season (PLAN.md 8.4, user decision 2026-12-17): when it ends and a
 * live countdown. The last seven days turn it into a banner in the accent colour (dark on the light page,
 * light on the dark) with the race. Past its date with a tournament live it's overtime: the same banner,
 * counting the tournament's series down.
 */
export function SeasonBand({ name, endsAt, endedAt, race, overtime, bleed = 0 }: Props) {
  const [now, setNow] = useState<number>(() => Date.now());
  const clock = seasonClock(endsAt, endedAt, now);
  // Ticks only while Stats is the screen in view.
  const [focused, setFocused] = useState<boolean>(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const ticking = clock.kind === 'counting' && focused;
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);

  if (clock.kind === 'none') return null;
  if (clock.kind === 'held') {
    // Past its date and still open. With a live tournament it's overtime (user request 2026-12-17: as
    // loud as the countdown): the series left count down instead of the clock, one mark per series.
    if (!overtime || overtime.total === 0) {
      return (
        <View style={styles.band} accessible accessibilityLabel={`${name} is closing.`}>
          <Text variant="label" style={styles.bold}>
            {name} is closing.
          </Text>
        </View>
      );
    }
    const left = overtime.total - overtime.played;
    const line = `${name} ends when the live tournament has its champion.`;
    return (
      <View style={[styles.banner, { marginHorizontal: -bleed, paddingHorizontal: bleed || space.lg }]} accessible accessibilityLabel={`Overtime. ${line} ${left} of ${overtime.total} series left.`}>
        <View style={styles.row}>
          <Text fixed style={[styles.big, styles.onBanner]} numberOfLines={1}>
            Overtime
          </Text>
          <Text fixed style={[styles.clock, styles.onBannerMuted]}>
            {left === 1 ? 'The final' : `${left} left`}
          </Text>
        </View>
        <View style={styles.marks}>
          {Array.from({ length: overtime.total }, (_, i) => (
            <View key={i} style={[styles.mark, i < overtime.played ? styles.markPlayed : styles.markLeft]} />
          ))}
        </View>
        <Text variant="label" style={styles.onBannerMuted}>
          {line}
        </Text>
      </View>
    );
  }

  const on = endFormat.format(Date.parse(endsAt!));
  const days = clock.days === 1 ? '1 day' : `${clock.days} days`;
  const label = `${name} ends ${on}, in ${clock.days > 0 ? `${days} ` : ''}${clock.clock}.`;

  if (clock.lastWeek) {
    return (
      <View style={[styles.banner, { marginHorizontal: -bleed, paddingHorizontal: bleed || space.lg }]} accessible accessibilityLabel={`${label}${race ? ` ${race}` : ''}`}>
        <View style={styles.row}>
          <Text fixed style={[styles.big, styles.onBanner]} numberOfLines={1}>
            {clock.days > 0 ? `${days} left` : 'Last day'}
          </Text>
          <Text fixed style={[styles.clock, styles.onBannerMuted]}>
            {clock.clock}
          </Text>
        </View>
        <Text variant="label" style={styles.onBannerMuted}>
          {`${name} ends ${on}.${race ? ` ${race}` : ''}`}
        </Text>
      </View>
    );
  }

  // One quiet line (owner 2026-12-19: "it has way too much height"): when it ends on the left, the count on the right.
  return (
    <View style={[styles.band, styles.row]} accessible accessibilityLabel={label}>
      <Text variant="label" muted numberOfLines={1} style={styles.when}>
        {name} ends <Text variant="label" style={styles.bold}>{on}</Text>
      </Text>
      <View style={styles.count}>
        <Text fixed style={styles.small}>
          {clock.days}
        </Text>
        <Text fixed style={[styles.smallUnit, { color: colors.textMuted }]}>
          d
        </Text>
        <Text fixed style={styles.small}>
          {clock.clock}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The page puts its usual gap under it; the line sits closer to what it's about.
  band: { paddingTop: space.xs, marginBottom: -space.md },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md },
  when: { flexShrink: 1 },
  small: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26, color: colors.text, fontVariant: ['tabular-nums'] },
  smallUnit: { fontFamily: fonts.display, fontSize: 15, lineHeight: 26, marginRight: 6 },
  bold: { fontFamily: fonts.bold },
  count: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  big: { fontFamily: fonts.display, fontSize: 40, lineHeight: 40, color: colors.text, fontVariant: ['tabular-nums'] },
  clock: { fontFamily: fonts.display, fontSize: 28, lineHeight: 30, fontVariant: ['tabular-nums'] },
  banner: { backgroundColor: colors.accent, paddingVertical: space.md, gap: space.xs },
  onBanner: { color: colors.onAccent, fontSize: 48, lineHeight: 46 },
  onBannerMuted: { color: colors.onAccent, opacity: 0.75 },
  marks: { flexDirection: 'row', gap: 4, marginVertical: space.xs },
  mark: { flex: 1, height: 6, borderRadius: 1 },
  markPlayed: { backgroundColor: colors.onAccent },
  markLeft: { backgroundColor: colors.onAccent, opacity: 0.25 },
});
