import type { Rivalry } from '@arena/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pile, pileHeight } from '@/src/games/mlbb/stats/Towers';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const COLUMNS = 3;
const TALLEST = 66;

/**
 * Every pair that has played, as two small piles of coins: their wins against each other (PLAN.md 8.4, owner
 * 2027-01-02). The one ahead is on the left in gold; level, both are steel. It opens nothing.
 */
export function HeadToHead({ pairs, nameOf }: { pairs: Rivalry[]; nameOf: (id: number) => string }) {
  const [w, setW] = useState<number>(0);
  const card = Math.floor((w - space.sm * (COLUMNS - 1)) / COLUMNS);
  const coin = Math.min(44, Math.floor((card - 14) / 2));
  // One height for every pair, so the piles can be compared across cards.
  const most = Math.max(1, ...pairs.map((p) => p.aWins));
  const step = Math.min(coin / 15, TALLEST / most);
  const tall = Math.ceil(pileHeight(most, coin, step));
  return (
    <View style={styles.grid} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
      {w > 0 &&
        pairs.map((p) => {
          const ahead = p.aWins > p.bWins;
          const side = (id: number, wins: number, gold: boolean) => (
            <View style={styles.side}>
              <View style={[styles.pile, { height: tall }]}>
                <Pile count={wins} metal={gold ? 'gold' : 'steel'} width={coin} step={step} />
              </View>
              <Text fixed style={styles.wins} color={gold ? colors.winner : colors.text}>
                {wins}
              </Text>
              <Text variant="small" muted numberOfLines={1}>
                {nameOf(id)}
              </Text>
            </View>
          );
          return (
            <View key={`${p.aId}-${p.bId}`} style={[styles.card, { width: card }]} accessible
              accessibilityLabel={`${nameOf(p.aId)} ${p.aWins} ${p.aWins === 1 ? 'win' : 'wins'}, ${nameOf(p.bId)} ${p.bWins}`}>
              {side(p.aId, p.aWins, ahead)}
              {side(p.bId, p.bWins, false)}
            </View>
          );
        })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  card: { flexDirection: 'row', paddingHorizontal: 4, paddingTop: 14, paddingBottom: 10, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  side: { flex: 1, alignItems: 'center' },
  pile: { justifyContent: 'flex-end' },
  wins: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, paddingTop: 4, marginTop: 6 },
});
