import { StyleSheet, View } from 'react-native';

import { raceColour } from '@/src/games/mlbb/stats/RaceChart';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

interface Props {
  aId: number;
  bId: number;
  aWins: number;
  bWins: number;
  played: number;
  memberIds: number[];
  nameOf: (id: number) => string;
  /** No side padding (inside a sheet that already has it). */
  flush?: boolean;
}

/**
 * A rivalry as a tug of war (PLAN.md 8.4): the leader on the left, each side of the rope in that
 * player's series colour, a white tick at 50/50 so the lean reads at a glance. Under it, how many
 * they have played. Names and numbers stay in text colours.
 */
export function RivalryRow({ aId, bId, aWins, bWins, played, memberIds, nameOf, flush }: Props) {
  const aLeads = aWins >= bWins;
  const left = aLeads ? { id: aId, wins: aWins } : { id: bId, wins: bWins };
  const right = aLeads ? { id: bId, wins: bWins } : { id: aId, wins: aWins };
  const level = left.wins === right.wins;

  return (
    <View
      style={[styles.root, flush && styles.flush]}
      accessible
      accessibilityLabel={`${nameOf(left.id)} ${left.wins}, ${nameOf(right.id)} ${right.wins}, ${played} played`}>
      <View style={styles.names}>
        <Text numberOfLines={1} style={[styles.flex, !level && styles.bold]}>
          {nameOf(left.id)}
        </Text>
        <Text numberOfLines={1} muted={!level} style={[styles.flex, styles.right]}>
          {nameOf(right.id)}
        </Text>
      </View>

      <View style={styles.rope}>
        <Text numeric style={styles.score}>
          {left.wins}
        </Text>
        <View style={styles.bar}>
          <View style={[styles.side, styles.sideLeft, { flex: Math.max(left.wins, 0.0001), backgroundColor: raceColour(memberIds, left.id) }]} />
          <View style={[styles.side, styles.sideRight, { flex: Math.max(right.wins, 0.0001), backgroundColor: raceColour(memberIds, right.id) }]} />
          <View style={styles.tick} />
        </View>
        <Text numeric muted={!level} style={[styles.score, styles.right]}>
          {right.wins}
        </Text>
      </View>

      <View style={styles.meta}>
        <Text variant="small" muted numeric style={styles.flex}>
          {played} played
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.xs },
  flush: { paddingHorizontal: 0 },
  names: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
  right: { textAlign: 'right' },
  bold: { fontFamily: fonts.bold },
  rope: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  score: { fontFamily: fonts.extraBold, fontSize: 22, lineHeight: 26, minWidth: 28 },
  bar: { flex: 1, flexDirection: 'row', height: 10, gap: 2, justifyContent: 'center' },
  side: { height: 10 },
  sideLeft: { borderTopLeftRadius: 5, borderBottomLeftRadius: 5 },
  sideRight: { borderTopRightRadius: 5, borderBottomRightRadius: 5 },
  tick: { position: 'absolute', left: '50%', top: -4, width: 2, height: 18, marginLeft: -1, borderRadius: 1, backgroundColor: colors.text },
  meta: { flexDirection: 'row', alignItems: 'center' },
});
