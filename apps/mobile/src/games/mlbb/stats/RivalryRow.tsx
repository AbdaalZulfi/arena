import type { Rivalry } from '@arena/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line, Polygon } from 'react-native-svg';

import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const HEIGHT = 64;
const FACE = 40;
const DIGIT = 44;
/** How much of the row a name may take beside its face. */
const NAME = 84;

/**
 * A rivalry on Stats (PLAN.md 8.4; owner 2026-12-19): two people and the line between them, a tug of war.
 * Each player's own face at their end with their name beside it ("having the profile over here would make
 * much more sense"; heroes' pictures were tried and meant nothing here). Their wins against the other stand
 * on either side of a leaning line, and the line stands where the wins put it: pushed towards whoever is
 * behind, the ground won in amber. Level: the line in the middle and no amber.
 *
 * It's one short row and it opens nothing: a page behind it was built and dropped the same day ("it does
 * not bring that much value ... the top one already explains all of the players").
 */
export function RivalryRow({ r, nameOf }: { r: Rivalry; nameOf: (id: number) => string }) {
  const [w, setW] = useState<number>(0);
  const a = nameOf(r.aId);
  const b = nameOf(r.bId);
  const total = r.aWins + r.bWins;
  const lean = Math.round(HEIGHT * 0.16);
  // Where the line stands: the middle when level, pushed towards whoever is behind, and never so far
  // that a number runs into a name (each number needs its own width beside the line).
  const room = (wins: number) => space.edge + FACE + space.sm + NAME + String(wins).length * DIGIT * 0.44 + 12 + lean * 0.5;
  const wish = w * (0.5 + ((total === 0 ? 0.5 : r.aWins / total) - 0.5) * 0.6);
  const least = room(r.aWins);
  const most = w - room(r.bWins);
  const x = Math.round(least > most ? w / 2 : Math.min(most, Math.max(least, wish)));
  const lead = r.aWins > r.bWins ? 'a' : r.bWins > r.aWins ? 'b' : null;
  const tone = (mine: number, theirs: number) => (mine > theirs ? colors.winner : mine === theirs ? colors.text : colors.textMuted);
  const who = (id: number, name: string, right: boolean) => (
    <View style={[styles.who, right ? styles.whoRight : styles.whoLeft]}>
      <PlayerFace userId={id} name={name} size={FACE} />
      <Text style={styles.name} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
  return (
    <View
      style={styles.row}
      onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}
      accessible
      accessibilityLabel={`${a} ${r.aWins} ${r.aWins === 1 ? 'win' : 'wins'}, ${b} ${r.bWins}`}>
      {w > 0 && (
        <>
          <Svg style={StyleSheet.absoluteFill} width={w} height={HEIGHT} pointerEvents="none">
            {lead && (
              <Polygon
                points={lead === 'a' ? `0,0 ${x + lean},0 ${x - lean},${HEIGHT} 0,${HEIGHT}` : `${x + lean},0 ${w},0 ${w},${HEIGHT} ${x - lean},${HEIGHT}`}
                fill={colors.winner}
                fillOpacity={0.13}
              />
            )}
            <Line x1={x + lean} y1={0} x2={x - lean} y2={HEIGHT} stroke={lead ? colors.winnerEdge : colors.border} strokeWidth={2} />
          </Svg>
          <View pointerEvents="none" style={[styles.noBox, { right: w - x + 12 }]}>
            <Text fixed style={styles.no} color={tone(r.aWins, r.bWins)}>{r.aWins}</Text>
          </View>
          <View pointerEvents="none" style={[styles.noBox, { left: x + 12 }]}>
            <Text fixed style={styles.no} color={tone(r.bWins, r.aWins)}>{r.bWins}</Text>
          </View>
        </>
      )}
      {who(r.aId, a, false)}
      {who(r.bId, b, true)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: HEIGHT, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, overflow: 'hidden' },
  who: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center', gap: space.sm, maxWidth: FACE + space.sm + NAME },
  whoLeft: { left: space.edge, flexDirection: 'row' },
  whoRight: { right: space.edge, flexDirection: 'row-reverse' },
  name: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, flexShrink: 1 },
  noBox: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  no: { fontFamily: fonts.display, fontSize: DIGIT, lineHeight: DIGIT, paddingTop: 5 },
});
