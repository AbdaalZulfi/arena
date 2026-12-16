import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { signed, type Series, type TableRow, type Tournament } from '@/src/core/tournaments/api';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Row } from '@/src/ui/List';
import { Text } from '@/src/ui/Text';

export const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

/**
 * A stage's table, inside a card (user decisions 2026-12-14/16: on the Bracket tab, with the kills that
 * settle a tie). One row per player in table order: place, name, one dot per match in playing order
 * (filled won, ring lost, faint still to play), the record, and kills for and against with the difference. Text colours
 * only; amber and ♛ are the champion's.
 */
export function StandingsRows({ t, rows, games, nameOf, scoreLabel }: {
  t: Tournament;
  rows: TableRow[];
  /** The stage's matches. */
  games: Series[];
  nameOf: (id: number | null | undefined) => string;
  scoreLabel: string;
}) {
  const { width } = useWindowDimensions();
  return (
    <>
      <View style={styles.head} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.flex} />
        <Text variant="small" muted style={styles.record}>W–L</Text>
        <Text variant="small" muted style={styles.score}>{scoreLabel}</Text>
        <Text variant="small" muted style={styles.diff}>+/−</Text>
      </View>
      {rows.map((r, i) => {
        const mine = games.filter((g) => g.player1Id === r.userId || g.player2Id === r.userId);
        const left = mine.filter((g) => g.winnerId == null).length;
        const champ = t.championUserId === r.userId;
        return (
          <Row key={r.userId} divider={i > 0}
            label={`${ordinal(i + 1)}, ${nameOf(r.userId)}${champ ? ', champion' : ''}, ${r.wins} won, ${r.losses} lost, ${r.scored} ${scoreLabel} to ${r.conceded}${left ? `, ${left} to play` : ''}`}>
            <Text fixed style={styles.pos}>
              {i + 1}
            </Text>
            <Text style={[styles.flex, champ && styles.champ]} numberOfLines={1}>
              {champ ? `♛ ${nameOf(r.userId)}` : nameOf(r.userId)}
            </Text>
            {/* On a narrow phone the numbers need the room. */}
            {width >= 360 && <View style={styles.track}>
              {mine.map((g) => (
                <View key={g.id} style={[styles.pip, g.winnerId == null ? styles.left : g.winnerId === r.userId ? styles.won : styles.lost]} />
              ))}
            </View>}
            <Text numeric style={styles.record}>{`${r.wins}–${r.losses}`}</Text>
            <Text numeric muted style={styles.score}>{`${r.scored}–${r.conceded}`}</Text>
            <Text numeric style={styles.diff}>{signed(r.scored - r.conceded)}</Text>
          </Row>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm },
  flex: { flex: 1, minWidth: 0 },
  pos: { width: 14, fontFamily: fonts.display, fontSize: 22, color: colors.textMuted },
  champ: { color: colors.winner, fontFamily: fonts.bold },
  track: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: 90 },
  pip: { width: 10, height: 10, borderRadius: 5 },
  won: { backgroundColor: colors.text },
  lost: { borderWidth: 2, borderColor: colors.textMuted },
  left: { width: 6, height: 6, borderRadius: 3, marginHorizontal: 2, backgroundColor: colors.border },
  record: { width: 34, textAlign: 'right' },
  score: { width: 46, textAlign: 'right' },
  diff: { width: 28, textAlign: 'right' },
});
