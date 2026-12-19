import type { BookRecord } from '@arena/shared';
import { StyleSheet, View } from 'react-native';

import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** What each record is called, and the word after its number. The losing run isn't shown (owner 2026-12-19: no losses on Stats). */
const SHOWN: Partial<Record<BookRecord['key'], { title: string; unit: (n: number) => string }>> = {
  streak: { title: 'Longest win streak', unit: () => 'in a row' },
  flawless: { title: 'Wins without dying', unit: (n) => (n === 1 ? 'win' : 'wins') },
  clutch: { title: 'Wins by one kill', unit: (n) => (n === 1 ? 'win' : 'wins') },
};

/**
 * The record book (PLAN.md 8.4) of the season on screen, built as the rows under the leader are (owner
 * 2026-12-19: "we can do so much better", after a number with a phrase and a small face): whoever holds the
 * record, their own face first; the record's plain name with their name under it; and its number with its
 * word on the right. Records held together show every holder.
 */
export function RecordBook({ records, nameOf, columns = 1, bleed = 0 }: {
  records: BookRecord[];
  nameOf: (id: number) => string;
  columns?: 1 | 2;
  /** Phones: how far the rows run past the page's padding, to the window's edges. */
  bleed?: number;
}) {
  const shown = records.flatMap((r) => {
    const look = SHOWN[r.key];
    return look ? [{ r, look }] : [];
  });
  if (shown.length === 0) return null;
  return (
    <View>
      <Text fixed accessibilityRole="header" style={styles.h}>
        The record book
      </Text>
      <View style={[columns === 2 && styles.grid, bleed > 0 && { marginHorizontal: -bleed }]}>
        {shown.map(({ r, look }) => {
          const who = r.holders.map(nameOf).join(' and ');
          return (
            <View key={r.key} style={[styles.row, { paddingHorizontal: bleed > 0 ? bleed : space.lg }, columns === 2 && styles.half]}
              accessible accessibilityLabel={`${look.title}: ${r.count} ${look.unit(r.count)}, ${who}`}>
              <View style={styles.faces}>
                {r.holders.slice(0, 3).map((id, i) => (
                  <View key={id} style={i > 0 && styles.overlap}>
                    <PlayerFace userId={id} name={nameOf(id)} size={52} />
                  </View>
                ))}
              </View>
              <View style={styles.flex}>
                <Text style={styles.title} numberOfLines={1}>{look.title}</Text>
                <Text variant="label" muted numberOfLines={1}>
                  {who}
                </Text>
              </View>
              <Text fixed style={styles.value}>
                {r.count}
                <Text fixed style={styles.unit}>{` ${look.unit(r.count)}`}</Text>
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  h: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26, letterSpacing: 0.4, color: colors.text, marginBottom: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.lg, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  half: { width: '47%', flexGrow: 1 },
  faces: { flexDirection: 'row' },
  overlap: { marginLeft: -18 },
  flex: { flex: 1 },
  title: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22 },
  value: { fontFamily: fonts.display, fontSize: 40, lineHeight: 38, paddingTop: 4, color: colors.text },
  unit: { fontFamily: fonts.display, fontSize: 18, lineHeight: 38, letterSpacing: 0.4, color: colors.text },
});
