import { StyleSheet, View } from 'react-native';

import type { Series, TableRow, Tournament } from '@/src/core/tournaments/api';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Row } from '@/src/ui/List';
import { Text } from '@/src/ui/Text';

const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

/**
 * The standings as a small chart, inside a Group (user decisions 2026-12-14: no plain score table,
 * and on Overview only). One row per player in table order: place, name, one dot per match in playing
 * order (filled won, ring lost, faint still to play) and the record. Text colours only; amber and ♛
 * are the champion's.
 */
export function StandingsRows({ t, rows, nameOf }: { t: Tournament; rows: TableRow[]; nameOf: (id: number | null | undefined) => string }) {
  const games = t.series.filter((s) => s.player1Id != null && s.player2Id != null);
  return (
    <>
      {rows.map((r, i) => {
        const mine: Series[] = games.filter((g) => g.player1Id === r.userId || g.player2Id === r.userId);
        const left = mine.filter((g) => g.winnerId == null).length;
        const champ = t.championUserId === r.userId;
        return (
          <Row key={r.userId} divider={i > 0}
            label={`${ordinal(i + 1)}, ${nameOf(r.userId)}${champ ? ', champion' : ''}, ${r.wins} won, ${r.losses} lost${left ? `, ${left} to play` : ''}`}>
            <Text fixed style={styles.pos}>
              {i + 1}
            </Text>
            <Text style={[styles.name, champ && styles.champ]} numberOfLines={1}>
              {champ ? `♛ ${nameOf(r.userId)}` : nameOf(r.userId)}
            </Text>
            <View style={styles.track}>
              {mine.map((g) => (
                <View key={g.id} style={[styles.pip, g.winnerId == null ? styles.left : g.winnerId === r.userId ? styles.won : styles.lost]} />
              ))}
            </View>
            <Text numeric muted style={styles.record}>{`${r.wins}–${r.losses}`}</Text>
          </Row>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  pos: { width: 16, fontFamily: fonts.display, fontSize: 22, color: colors.textMuted },
  name: { flex: 1 },
  champ: { color: colors.winner, fontFamily: fonts.bold },
  track: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: 150 },
  pip: { width: 12, height: 12, borderRadius: 6 },
  won: { backgroundColor: colors.text },
  lost: { borderWidth: 2, borderColor: colors.textMuted },
  left: { width: 6, height: 6, borderRadius: 3, marginHorizontal: 3, backgroundColor: colors.border },
  record: { minWidth: 32, textAlign: 'right', marginLeft: space.sm },
});
