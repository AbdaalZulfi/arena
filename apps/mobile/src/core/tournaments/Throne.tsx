import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { Worn } from '@/src/core/tags/Worn';
import type { Tournament } from '@/src/core/tournaments/api';
import type { FaceOf } from '@/src/core/tournaments/Step';
import { colors, fonts } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const HEIGHT = 186;

/** The champion over their bracket, in amber light. Nothing while nobody has won it (owner 2027-01-02: no empty throne). */
export function Throne({ t, width: W, leagueId, nameOf, face: Face }: {
  t: Tournament;
  width: number;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  face?: FaceOf;
}) {
  const champion = t.championUserId;
  if (champion == null) return null;
  return (
    <View style={styles.throne} accessible accessibilityLabel={`${nameOf(champion)} is the champion`}>
      <Svg style={StyleSheet.absoluteFill} width={W} height={HEIGHT} pointerEvents="none">
        <Defs>
          <RadialGradient id="throne" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.winner} stopOpacity={0.5} />
            <Stop offset="1" stopColor={colors.winner} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={W / 2} cy={92} rx={W * 0.48} ry={92} fill="url(#throne)" />
      </Svg>
      <Text fixed style={styles.crown}>♛</Text>
      {Face && <View style={styles.face}><Face leagueId={leagueId} userId={champion} name={nameOf(champion)} size={88} /></View>}
      <Worn userId={champion} size={40} middle><Text fixed style={styles.champion} numberOfLines={1}>{nameOf(champion)}</Text></Worn>
    </View>
  );
}

const styles = StyleSheet.create({
  throne: { height: HEIGHT, alignItems: 'center', justifyContent: 'center' },
  crown: { color: colors.winner, fontFamily: fonts.bold, fontSize: 34, lineHeight: 34, marginBottom: -4 },
  face: { borderRadius: 50, borderWidth: 4, borderColor: colors.winner, backgroundColor: colors.bg },
  champion: { fontFamily: fonts.display, fontSize: 46, lineHeight: 48, letterSpacing: 0.6, color: colors.winner },
});
