import { StyleSheet, View } from 'react-native';

import { HILL_WINS } from '@/src/core/tournaments/api';
import { colors, palettes } from '@/src/theme/tokens';

/** King of the Hill: wins as king, one dot for each of the three that take the title. `on`: the colour on a picture, which is dark in both themes. */
export function HillPips({ wins, won, on }: { wins: number; won?: boolean; on?: string }) {
  const tone = won ? (on ? palettes.dark.winner : colors.winner) : (on ?? colors.text);
  return (
    <View style={styles.pips}>
      {Array.from({ length: Math.max(HILL_WINS, wins) }, (_, n) => (
        <View key={n} style={[styles.pip, { borderColor: n < wins ? tone : (on ?? colors.textMuted) }, n < wins && { backgroundColor: tone }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pips: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pip: { width: 11, height: 11, borderRadius: 6, borderWidth: 1.5 },
});
