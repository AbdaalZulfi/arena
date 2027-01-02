import { ordinal } from '@arena/shared';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Worn } from '@/src/core/tags/Worn';
import { HILL_WINS, type Hill } from '@/src/core/tournaments/api';
import { HillPips } from '@/src/core/tournaments/HillPips';
import type { PictureProps } from '@/src/core/tournaments/Step';
import { ART, PHONE_RATIO, STAGE } from '@/src/core/tournaments/TypePicture';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { PulseDot } from '@/src/ui/PulseDot';
import { Text } from '@/src/ui/Text';

const MAX = 520;

/**
 * King of the Hill as the hill itself (owner 2027-01-02): the king under the crown, whoever plays them next
 * on the slope, and the rest of the line below it in order. The dots are wins as king. Won: the champion
 * under the crown, in amber, and the others by their wins.
 */
export function HillPicture({ tournament: t, hill, leagueId, nameOf, face: Face, live, width }: PictureProps & { hill: Hill }) {
  const W = Math.min(width, MAX);
  const H = Math.round((W - 2) * PHONE_RATIO);
  // Room under the faces for the name, the dots and the words, whatever the picture's size.
  const tall = Math.round(Math.max(H * 0.58 + 140, H * 0.66 + 122));
  const champion = t.championUserId;
  const winsOf = (id: number) => hill.wins.get(id) ?? 0;
  const on = t.series.some((s) => s.stage === 'hill' && s.winnerId == null && live.includes(s.id));
  const others = champion == null ? hill.line : [hill.king, ...hill.line].filter((id) => id !== champion).sort((a, b) => winsOf(b) - winsOf(a));
  const top = champion ?? hill.king;
  const next = champion == null ? others[0] : undefined;
  const line = next == null ? others : others.slice(1);

  const spot = (id: number, x: number, y: number, size: number, says: string) => {
    const won = id === champion;
    return (
      <View style={[styles.spot, { left: W * x - 60, top: H * y }]} accessible accessibilityLabel={`${nameOf(id)}, ${says}, ${winsOf(id)} of ${HILL_WINS} wins as king`}>
        {Face && <View style={[styles.ring, { borderColor: won ? colors.winner : colors.text }]}><Face leagueId={leagueId} userId={id} name={nameOf(id)} size={size} /></View>}
        <Worn userId={id} size={20} middle><Text fixed style={styles.name} color={won ? colors.winner : colors.text} numberOfLines={1}>{nameOf(id)}</Text></Worn>
        <HillPips wins={winsOf(id)} won={won} on={colors.text} />
        <View style={styles.says}>
          {id === next && on && <PulseDot />}
          <Text variant="small" color={colors.text}>{says}</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <View style={[styles.stage, { width: W, height: tall }]}>
        <Image source={ART.king_of_the_hill!.phone} style={{ width: W - 2, height: H }} contentFit="cover" />
        <Svg style={StyleSheet.absoluteFill} width={W} height={tall} pointerEvents="none">
          <Defs>
            <LinearGradient id="hillFoot" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.5" stopColor={STAGE} stopOpacity={0} />
              <Stop offset="0.86" stopColor={STAGE} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width={W} height={tall} fill="url(#hillFoot)" />
        </Svg>
        {spot(top, 0.335, 0.58, 64, champion != null ? 'Champion' : 'King')}
        {next != null && spot(next, 0.76, 0.66, 48, on ? 'Playing now' : 'Plays next')}
      </View>
      {line.length > 0 && (
        <View style={{ width: W }}>
          {line.map((id, i) => (
            <View key={id} style={[styles.row, i > 0 && styles.divider]} accessible accessibilityLabel={`${nameOf(id)}, ${champion == null ? `${ordinal(i + 2)} in line, ` : ''}${winsOf(id)} of ${HILL_WINS} wins as king`}>
              {Face && <Face leagueId={leagueId} userId={id} name={nameOf(id)} size={40} />}
              <View style={styles.flex}>
                <Worn userId={id} size={22}><Text fixed style={styles.rowName} numberOfLines={1}>{nameOf(id)}</Text></Worn>
                {champion == null && <Text variant="small" muted>{`${ordinal(i + 2)} in line`}</Text>}
              </View>
              <HillPips wins={winsOf(id)} />
            </View>
          ))}
        </View>
      )}
      <Text variant="small" muted>{`A dot is a win as king. First to ${HILL_WINS} takes the title.`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  stage: { borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: STAGE, overflow: 'hidden' },
  spot: { position: 'absolute', width: 120, alignItems: 'center', gap: 3 },
  ring: { borderRadius: radius.full, borderWidth: 2 },
  name: { fontFamily: fonts.display, fontSize: 22, lineHeight: 25, letterSpacing: 0.4 },
  says: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 58, paddingVertical: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  rowName: { fontFamily: fonts.display, fontSize: 22, lineHeight: 25, letterSpacing: 0.4 },
});
