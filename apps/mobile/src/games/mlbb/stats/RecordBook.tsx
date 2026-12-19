import type { BookRecord } from '@arena/shared';
import { StyleSheet, View } from 'react-native';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];

/**
 * The record book (PLAN.md 8.4) of the season on screen: the number big with what it is set beside it in the
 * same type, as the top of the page says "6 wins" (owner 2026-12-19), then who holds it.
 */
export function RecordBook({ records, nameOf, columns = 1 }: {
  records: BookRecord[];
  nameOf: (id: number) => string;
  faceOf: (id: number) => Hero | null;
  roles: MlbbBootstrap['roles'];
  columns?: 1 | 2;
}) {
  if (records.length === 0) return null;
  return (
    <View>
      <Text fixed accessibilityRole="header" style={styles.h}>
        The record book
      </Text>
      <View style={columns === 2 ? styles.grid : undefined}>
        {records.map((r) => {
          const who = r.holders.map(nameOf).join(' and ');
          return (
            <View key={r.what} style={[styles.row, columns === 2 && styles.half]} accessible accessibilityLabel={`${r.value} ${r.what}, ${who}`}>
              <View style={styles.flex}>
                <Text fixed style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
                  {r.value}
                  <Text fixed style={styles.what}>{` ${r.what}`}</Text>
                </Text>
                <Text variant="label" muted numberOfLines={2} style={styles.who}>
                  {who}
                </Text>
              </View>
              <View style={styles.faces}>
                {r.holders.slice(0, 3).map((id, i) => (
                  <View key={id} style={[styles.face, i > 0 && styles.overlap]}>
                    <PlayerFace userId={id} name={nameOf(id)} size={40} />
                  </View>
                ))}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  h: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26, letterSpacing: 0.4, color: colors.text, marginBottom: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.section },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.lg, borderTopWidth: 1, borderTopColor: colors.border },
  half: { width: '47%', flexGrow: 1 },
  value: { fontFamily: fonts.display, fontSize: 60, lineHeight: 56, paddingTop: 6, color: colors.text },
  what: { fontFamily: fonts.display, fontSize: 24, lineHeight: 56, letterSpacing: 0.4, color: colors.text },
  who: { marginTop: -10 },
  flex: { flex: 1 },
  faces: { flexDirection: 'row' },
  face: { borderRadius: 22, borderWidth: 2, borderColor: colors.bg },
  overlap: { marginLeft: -12 },
});
