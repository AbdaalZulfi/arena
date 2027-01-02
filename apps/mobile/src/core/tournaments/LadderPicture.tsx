import { StyleSheet, View } from 'react-native';

import { LAST_STEP, type Ladder } from '@/src/core/tournaments/api';
import type { PictureProps } from '@/src/core/tournaments/Step';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { PulseDot } from '@/src/ui/PulseDot';
import { Text } from '@/src/ui/Text';

const FACE = 38;
/** How wide the steps' names are, and a player on a step. */
const LABEL = 112;
const PERSON = 56;

/**
 * The Climb as the ladder itself (owner 2027-01-02): the title on top, four steps and the ground, and everyone
 * on the step they stand on. Under a step's name, what playing from it is like (note: the game's own words,
 * MLBB: how many heroes). Won: the champion is at the top, in amber.
 */
export function LadderPicture({ tournament: t, ladder, note, leagueId, nameOf, face: Face, live, width }: PictureProps & { ladder: Ladder; note?: (step: number) => string }) {
  const champion = t.championUserId;
  const rows = Array.from({ length: LAST_STEP + 2 }, (_, i) => LAST_STEP + 1 - i);
  const standsOn = (id: number) => (id === champion ? LAST_STEP + 1 : Math.min(LAST_STEP, ladder.steps.get(id) ?? 0));
  const playing = new Set(t.series.filter((s) => s.winnerId == null && live.includes(s.id)).flatMap((s) => [s.player1Id, s.player2Id]));
  return (
    <View style={{ width }}>
      <View style={[styles.rail, styles.railLeft]} />
      <View style={[styles.rail, styles.railRight]} />
      {rows.map((step) => {
        const top = step > LAST_STEP;
        const here = t.entries.map((e) => e.userId).filter((id) => standsOn(id) === step);
        const name = top ? 'The title' : step === 0 ? 'Ground' : `Step ${step}`;
        const says = top ? `Win from step ${LAST_STEP}` : [note?.(step), step === LAST_STEP ? 'no cards' : null].filter(Boolean).join(', ');
        return (
          <View key={step} style={[styles.row, step > 0 && styles.rung]} accessible
            accessibilityLabel={`${name}${says ? `, ${says}` : ''}. ${here.length > 0 ? here.map(nameOf).join(', ') : 'Nobody here'}`}>
            <View style={styles.label}>
              <Text fixed style={styles.name} color={top && champion != null ? colors.winner : undefined}>{name}</Text>
              {says !== '' && <Text variant="small" muted numberOfLines={1}>{says}</Text>}
            </View>
            <View style={styles.people}>
              {here.map((id) => (
                <View key={id} style={styles.person}>
                  {Face && <View style={[styles.ring, id === champion && styles.ringWon]}><Face leagueId={leagueId} userId={id} name={nameOf(id)} size={FACE} /></View>}
                  <View style={styles.who}>
                    {playing.has(id) && <PulseDot />}
                    <Text variant="small" numberOfLines={1} style={styles.shrink} color={id === champion ? colors.winner : undefined}>{nameOf(id)}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  rail: { position: 'absolute', top: 0, bottom: 0, width: 6, borderRadius: 3, backgroundColor: colors.track },
  railLeft: { left: 0 },
  railRight: { right: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 86, paddingVertical: space.sm, paddingLeft: space.lg + 6, paddingRight: space.sm + 6 },
  rung: { borderBottomWidth: 6, borderBottomColor: colors.track },
  label: { width: LABEL },
  name: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, letterSpacing: 0.4 },
  people: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', rowGap: space.sm },
  person: { width: PERSON, alignItems: 'center', gap: 2 },
  ring: { borderRadius: radius.full, borderWidth: 2, borderColor: colors.border },
  ringWon: { borderColor: colors.winner },
  who: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: PERSON - 4 },
  shrink: { flexShrink: 1 },
});
