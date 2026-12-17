import type { BookRecord } from '@arena/shared';
import { StyleSheet, View } from 'react-native';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];

/** The record book (PLAN.md 8.4), across every season: the number big, what it is, who holds it. */
export function RecordBook({ records, nameOf, faceOf, roles, columns = 1 }: {
  records: BookRecord[];
  nameOf: (id: number) => string;
  faceOf: (id: number) => Hero | null;
  roles: MlbbBootstrap['roles'];
  columns?: 1 | 2;
}) {
  if (records.length === 0) return null;
  return (
    <View>
      <Text variant="subheading" accessibilityRole="header" style={styles.h}>
        The record book
      </Text>
      <View style={columns === 2 ? styles.grid : undefined}>
        {records.map((r) => {
          const who = r.holders.map(nameOf).join(' and ');
          return (
            <View key={r.what} style={[styles.row, columns === 2 && styles.half]} accessible accessibilityLabel={`${r.value} ${r.what}, ${who}`}>
              <Text fixed style={styles.value}>
                {r.value}
              </Text>
              <View style={styles.flex}>
                <Text style={styles.bold}>{r.what}</Text>
                <Text variant="label" muted numberOfLines={2}>
                  {who}
                </Text>
              </View>
              <View style={styles.faces}>
                {r.holders.slice(0, 3).map((id, i) => (
                  <View key={id} style={[styles.face, i > 0 && styles.overlap]}>
                    <PlayerFace name={nameOf(id)} hero={faceOf(id)} roles={roles} size={40} />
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
  h: { marginBottom: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.section },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.lg, borderTopWidth: 1, borderTopColor: colors.border },
  half: { width: '47%', flexGrow: 1 },
  value: { fontFamily: fonts.display, fontSize: 60, lineHeight: 58, minWidth: 96, paddingTop: 6, color: colors.text },
  flex: { flex: 1 },
  bold: { fontFamily: fonts.bold },
  faces: { flexDirection: 'row' },
  face: { borderRadius: 22, borderWidth: 2, borderColor: colors.bg },
  overlap: { marginLeft: -12 },
});
