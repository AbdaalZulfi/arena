import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { stolenIn, type Series, type TableRow } from '@/src/core/tournaments/api';
import { StepCard, type PictureProps } from '@/src/core/tournaments/Step';
import { colors, fonts, iconStroke, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const WHO = 104;
const WINS = 46;

/**
 * The Joust as who beat who (owner 2027-01-02): a row for each player, a column for each opponent, and in
 * every box a letter for each game between them: W won, L lost, a dot still to play; W+ also took a win from
 * the loser (L−), with a Charge. First on top. A decider stands over it.
 */
export function RobinGrid({ games, rows, decider, total, ...p }: PictureProps & { games: Series[]; rows: TableRow[]; decider?: Series; total: number }) {
  const { tournament: t, leagueId, nameOf, face: Face, width: W, onTable } = p;
  const stolen = stolenIn(t).map((s) => s.id);
  const played = games.filter((s) => s.winnerId != null).length;
  const between = (a: number, b: number) => games.filter((s) => (s.player1Id === a && s.player2Id === b) || (s.player1Id === b && s.player2Id === a));
  const box = (W - 2 - WHO - WINS) / rows.length;
  const small = box < 40;
  return (
    <View style={styles.root}>
      {decider && <StepCard {...p} series={decider} />}
      <View style={styles.grid}>
        <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text variant="small" muted style={[styles.who, styles.headWho]}>Against</Text>
          {rows.map((c) => (
            <View key={c.userId} style={[styles.box, styles.headBox, { width: box }]}>
              {Face ? <Face leagueId={leagueId} userId={c.userId} name={nameOf(c.userId)} size={small ? 22 : 26} /> : <Text variant="small" numberOfLines={1}>{nameOf(c.userId)}</Text>}
            </View>
          ))}
          <Text variant="small" muted style={styles.winsHead}>Wins</Text>
        </View>
        {rows.map((r) => {
          const won = t.championUserId === r.userId;
          const tone = won ? colors.winner : undefined;
          return (
            <View key={r.userId} style={[styles.row, styles.line]} accessible
              accessibilityLabel={`${nameOf(r.userId)}, ${r.wins} wins, ${r.losses} losses. ${rows.filter((c) => c !== r).map((c) => { const g = between(r.userId, c.userId); return `Against ${nameOf(c.userId)}: ${g.filter((s) => s.winnerId === r.userId).length} won, ${g.filter((s) => s.winnerId === c.userId).length} lost`; }).join('. ')}`}>
              <View style={[styles.who, styles.person]}>
                {Face && <View style={[styles.ring, won && styles.ringWon]}><Face leagueId={leagueId} userId={r.userId} name={nameOf(r.userId)} size={28} /></View>}
                <Text fixed style={[styles.name, styles.flex]} color={tone} numberOfLines={1}>{nameOf(r.userId)}</Text>
              </View>
              {rows.map((c) => (
                <View key={c.userId} style={[styles.box, { width: box }, c === r && styles.self]}>
                  {c !== r && between(r.userId, c.userId).map((s) => (
                    s.winnerId == null ? <View key={s.id} style={styles.dot} />
                      : <Text key={s.id} fixed style={styles.letter} color={s.winnerId === r.userId ? (tone ?? colors.text) : colors.textMuted}>{`${s.winnerId === r.userId ? 'W' : 'L'}${!stolen.includes(s.id) ? '' : s.winnerId === r.userId ? '+' : '−'}`}</Text>
                  ))}
                </View>
              ))}
              <Text fixed style={styles.wins} color={tone}>{r.wins}</Text>
            </View>
          );
        })}
      </View>
      <Pressable accessibilityRole="button" onPress={onTable} style={({ pressed }) => [styles.foot, pressed && styles.pressed]} accessibilityLabel={`${played} of ${total} played. See the table`}>
        <Text variant="small" muted style={styles.flex}>{`${played} of ${total} played. Read across: W won, L lost.${stolen.length > 0 ? ' W+ also took a win from the loser.' : ''}`}</Text>
        <Text variant="small" muted>Table</Text>
        <ChevronRight size={16} strokeWidth={iconStroke} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  grid: { borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center' },
  line: { height: 58, borderTopWidth: 1, borderTopColor: colors.border },
  who: { width: WHO, paddingLeft: space.md },
  headWho: { paddingVertical: space.sm },
  person: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: space.sm },
  ring: { borderRadius: radius.full, borderWidth: 2, borderColor: colors.border },
  ringWon: { borderColor: colors.winner },
  name: { fontFamily: fonts.display, fontSize: 19, lineHeight: 22, letterSpacing: 0.3 },
  box: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  headBox: { height: 40, alignSelf: 'auto' },
  self: { backgroundColor: colors.surfaceRaised },
  letter: { fontFamily: fonts.display, fontSize: 21, lineHeight: 25 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.textMuted },
  winsHead: { width: WINS, textAlign: 'center' },
  wins: { width: WINS, textAlign: 'center', fontFamily: fonts.display, fontSize: 32, lineHeight: 36 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: space.touch },
  pressed: { opacity: 0.7 },
});
