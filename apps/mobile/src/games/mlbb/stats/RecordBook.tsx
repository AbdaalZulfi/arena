import type { BookRecord } from '@arena/shared';
import { StyleSheet, View } from 'react-native';

import { colors, fonts, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** What follows each record's number. The losing run isn't shown (owner 2026-12-19: no losses on Stats). */
const WORDS: Partial<Record<BookRecord['key'], (n: number) => string>> = {
  streak: (n) => `${n === 1 ? 'win' : 'wins'} in a row`,
  flawless: (n) => `${n === 1 ? 'win' : 'wins'} without dying`,
  clutch: (n) => `${n === 1 ? 'win' : 'wins'} by one kill`,
};

/**
 * The record book (PLAN.md 8.4) of the season on screen, as a small ledger (owner 2026-12-19: "a small log
 * book, not profile and everything all over ... concise, elegant", then his own layout: the record on the
 * left, "3 wins in a row", and the names on the right edge, no pictures). One thin line a record; records
 * held together name every holder.
 */
export function RecordBook({ records, nameOf, columns = 1 }: {
  records: BookRecord[];
  nameOf: (id: number) => string;
  columns?: 1 | 2;
}) {
  const shown = records.flatMap((r) => {
    const words = WORDS[r.key];
    return words ? [{ r, words: words(r.count) }] : [];
  });
  if (shown.length === 0) return null;
  return (
    <View>
      <Text fixed accessibilityRole="header" style={styles.h}>
        The record book
      </Text>
      <View style={columns === 2 && styles.grid}>
        {shown.map(({ r, words }) => {
          const who = r.holders.map(nameOf).join(', ');
          return (
            <View key={r.key} style={[styles.row, columns === 2 && styles.half]} accessible accessibilityLabel={`${r.count} ${words}: ${who}`}>
              <Text fixed style={styles.value}>
                {r.count}
              </Text>
              <Text numberOfLines={1} style={styles.flex}>
                {words}
              </Text>
              <Text numberOfLines={1} style={styles.who}>
                {who}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  h: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26, letterSpacing: 0.4, color: colors.text, marginBottom: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.section },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 46, borderTopWidth: 1, borderTopColor: colors.border },
  half: { width: '47%', flexGrow: 1 },
  flex: { flex: 1 },
  value: { fontFamily: fonts.display, fontSize: 28, lineHeight: 30, paddingTop: 3, minWidth: 22, color: colors.text },
  who: { flexShrink: 1, maxWidth: '45%', textAlign: 'right', fontFamily: fonts.bold },
});
