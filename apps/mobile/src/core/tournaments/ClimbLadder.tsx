import { StyleSheet, View } from 'react-native';

import type { Series, TableRow } from '@/src/core/tournaments/api';
import { FirstRoundCard, StepCard, type PictureProps } from '@/src/core/tournaments/Step';
import { colors, space } from '@/src/theme/tokens';

/**
 * A Challenge's one match, and a Climb played before 2027-01-02 (the new one is LadderPicture): the final on top, a card for each match below it, the
 * qualifier at its foot, and one rung between two of them ("too many steps" looked weird).
 */
export function ClimbLadder({ rungs, games, rows, width, ...p }: PictureProps & {
  rungs: Series[];
  /** The qualifier's games and its table, first to last. */
  games: Series[];
  rows: TableRow[];
}) {
  return (
    <View style={{ width }}>
      {/* One match is no ladder (two players, a Challenge). */}
      {(rungs.length > 1 || games.length > 0) && (
        <>
          <View style={[styles.rail, styles.railLeft]}><View style={styles.shine} /></View>
          <View style={[styles.rail, styles.railRight]}><View style={styles.shine} /></View>
        </>
      )}
      {[...rungs].reverse().map((s, i) => (
        <View key={s.id}>
          {i > 0 && <Rung />}
          <StepCard {...p} series={s} />
        </View>
      ))}
      {games.length > 0 && (
        <>
          <Rung />
          <FirstRoundCard {...p} games={games} rows={rows} title="Qualifier" words="First place waits in the final. Last place starts at the bottom." />
        </>
      )}
    </View>
  );
}

const Rung = () => <View style={styles.gap}><View style={styles.rung}><View style={styles.rungShine} /></View></View>;

const styles = StyleSheet.create({
  rail: { position: 'absolute', top: -10, bottom: -10, width: 10, borderRadius: 5, backgroundColor: colors.track, alignItems: 'center' },
  railLeft: { left: 28 },
  railRight: { right: 28 },
  shine: { flex: 1, width: 4, borderRadius: 2, backgroundColor: colors.textMuted },
  gap: { height: 48, justifyContent: 'center', paddingHorizontal: 34 },
  rung: { height: 12, borderRadius: 6, backgroundColor: colors.track, paddingTop: 2, paddingHorizontal: space.xs },
  rungShine: { height: 4, borderRadius: 2, backgroundColor: colors.textMuted },
});
