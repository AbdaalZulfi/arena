import { StyleSheet, View } from 'react-native';

import { Worn } from '@/src/core/tags/Worn';
import type { PictureProps } from '@/src/core/tournaments/Step';
import { isOut, livesLeft, livesOrder } from '@/src/core/tournaments/story';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** One life, and the room under it. */
const LIFE = 10;
const BETWEEN = 3;
const FACE = 44;

/**
 * Lucky Lives as stacks (owner 2027-01-02): a block for each life, the player on top of theirs, going down
 * with every one they lose; the blocks above them are the ones lost. Most lives first, the ones who are out last.
 */
export function LivesStacks({ tournament: t, leagueId, nameOf, face: Face, width: W }: PictureProps) {
  const rows = livesOrder(t);
  const most = Math.max(1, ...rows.map((e) => e.lives ?? 0));
  const col = Math.min(96, W / rows.length);
  return (
    <View>
      <View style={[styles.stacks, { minHeight: most * (LIFE + BETWEEN) + FACE + 20 }]}>
        {rows.map((e) => {
          const won = t.championUserId === e.userId;
          const left = livesLeft(e);
          const out = isOut(e);
          const wide = Math.min(64, col - 14);
          return (
            <View key={e.userId} style={[styles.stack, { width: col }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {Array.from({ length: (e.lives ?? 0) - left }, (_, i) => <View key={i} style={[styles.life, styles.lost, { width: wide }]} />)}
              <View style={[styles.face, out && styles.out]}>
                {Face && <View style={[styles.ring, won && styles.ringWon]}><Face leagueId={leagueId} userId={e.userId} name={nameOf(e.userId)} size={Math.min(FACE, col - 10)} /></View>}
              </View>
              {Array.from({ length: left }, (_, i) => <View key={i} style={[styles.life, { width: wide, backgroundColor: won ? colors.winner : colors.text }]} />)}
            </View>
          );
        })}
      </View>
      <View style={styles.names}>
        {rows.map((e) => {
          const won = t.championUserId === e.userId;
          const dealt = e.lives != null;
          return (
            <View key={e.userId} style={[styles.who, { width: col }, isOut(e) && !won && styles.out]} accessible
              accessibilityLabel={`${nameOf(e.userId)}, ${!dealt ? 'still to roll' : isOut(e) ? `out in round ${e.outInRound ?? 1}` : `${livesLeft(e)} of ${e.lives} lives left`}`}>
              <Text fixed style={styles.figure} color={won ? colors.winner : undefined}>{dealt ? livesLeft(e) : '–'}</Text>
              <Worn userId={e.userId} size={18} middle><Text variant="small" color={won ? colors.winner : undefined} numberOfLines={1}>{nameOf(e.userId)}</Text></Worn>
              <Text variant="small" muted numberOfLines={1}>{!dealt ? 'Not rolled' : isOut(e) ? 'Out' : livesLeft(e) === 1 ? 'life' : 'lives'}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stacks: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: colors.track, paddingBottom: BETWEEN },
  stack: { alignItems: 'center', gap: BETWEEN },
  life: { height: LIFE, borderRadius: 3 },
  lost: { borderWidth: 1, borderColor: colors.track, borderStyle: 'dashed' },
  face: { paddingVertical: 2 },
  ring: { borderRadius: radius.full, borderWidth: 2, borderColor: colors.border },
  ringWon: { borderColor: colors.winner },
  out: { opacity: 0.5 },
  names: { flexDirection: 'row', justifyContent: 'center', paddingTop: space.sm },
  who: { alignItems: 'center', paddingHorizontal: 2 },
  figure: { fontFamily: fonts.display, fontSize: 38, lineHeight: 42 },
});
