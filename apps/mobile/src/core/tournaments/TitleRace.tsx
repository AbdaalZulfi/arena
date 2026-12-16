import { ChevronRight, Crown } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import type { Series, TableRow, Tournament } from '@/src/core/tournaments/api';
import type { FaceOf } from '@/src/core/tournaments/Poster';
import { colors, fonts, iconStroke, space, themeName } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const CROWN_H = 92;
const TRACK_H = 220;
const FACE = 52;

/**
 * A round robin as a race to the crown (user decision 2026-12-16): a column per player, as high as their
 * wins, their face on top. The crown sits at the most wins anyone could have. Tap it for the table.
 */
export function TitleRace({ tournament: t, games, rows, leagueId, nameOf, face: Face, onTable }: {
  tournament: Tournament;
  games: Series[];
  rows: TableRow[];
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  face?: FaceOf;
  onTable: () => void;
}) {
  const W = useWindowDimensions().width - space.edge * 2;
  const champion = t.championUserId;
  const each = Math.max(1, ...rows.map((r) => games.filter((g) => g.player1Id === r.userId || g.player2Id === r.userId).length));
  const best = Math.max(0, ...rows.map((r) => r.wins));
  const played = games.filter((g) => g.winnerId != null).length;
  const light = champion ? colors.winner : '#FFFFFF';
  const col = Math.min(88, W / rows.length - space.sm);
  return (
    <Pressable accessibilityRole="button" onPress={onTable} style={({ pressed }) => pressed && styles.pressed}
      accessibilityLabel={`${champion ? `${nameOf(champion)} is the champion. ` : ''}${rows.map((r) => `${nameOf(r.userId)} ${r.wins} wins`).join(', ')}. ${played} of ${games.length} played. See the table`}>
      <Svg style={StyleSheet.absoluteFill} width={W} height={CROWN_H + 60} pointerEvents="none">
        <Defs>
          <RadialGradient id="race" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={light} stopOpacity={champion ? 0.45 : themeName === 'light' ? 1 : 0.14} />
            <Stop offset="1" stopColor={light} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={W / 2} cy={76} rx={W * 0.48} ry={76} fill="url(#race)" />
      </Svg>
      <View style={styles.crown}>
        {champion ? <Text fixed style={styles.won}>♛</Text> : <Crown size={56} strokeWidth={1} color={colors.text} />}
        <Text variant="small" muted>{champion ? `${nameOf(champion)} took it` : 'Most wins takes it'}</Text>
      </View>
      <View style={styles.finish} />
      <View style={styles.track}>
        {rows.map((r) => (
          <Column key={r.userId} share={r.wins / each} width={col} lit={champion === r.userId ? 'won' : r.wins > 0 && r.wins === best && !champion ? 'ahead' : null}
            face={Face ? <Face leagueId={leagueId} userId={r.userId} name={nameOf(r.userId)} size={FACE} /> : null} wins={r.wins} />
        ))}
      </View>
      <View style={styles.names}>
        {rows.map((r) => (
          <View key={r.userId} style={[styles.who, { width: col }]}>
            <Text fixed style={styles.name} color={champion === r.userId ? colors.winner : colors.text} numberOfLines={1}>{nameOf(r.userId)}</Text>
            <Text variant="small" muted numeric>{`${r.wins}–${r.losses}`}</Text>
          </View>
        ))}
      </View>
      <View style={styles.foot}>
        <Text variant="small" muted style={styles.flex}>{`${played} of ${games.length} played`}</Text>
        <Text variant="small" muted>Table</Text>
        <ChevronRight size={16} strokeWidth={iconStroke} color={colors.textMuted} />
      </View>
    </Pressable>
  );
}

function Column({ share, width, lit, face, wins }: { share: number; width: number; lit: 'won' | 'ahead' | null; face: ReactNode; wins: number }) {
  const still = useReducedMotion();
  const full = Math.max(36, (TRACK_H - FACE - 10) * share);
  const h = useSharedValue<number>(still ? full : 36);
  useEffect(() => {
    h.value = still ? full : withTiming(full, { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [full, still, h]);
  const style = useAnimatedStyle(() => ({ height: h.value }));
  return (
    <View style={[styles.column, { width }]}>
      <View style={[styles.ring, lit === 'won' && styles.ringWon, lit === 'ahead' && styles.ringAhead]}>{face}</View>
      <Animated.View style={[styles.bar, lit === 'won' ? styles.barWon : lit === 'ahead' ? styles.barAhead : null, style]}>
        <Text fixed style={styles.wins} color={lit ? colors.onAccent : colors.text}>{wins}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  crown: { height: CROWN_H, alignItems: 'center', justifyContent: 'center', gap: 2 },
  won: { color: colors.winner, fontFamily: fonts.bold, fontSize: 52, lineHeight: 56 },
  finish: { borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.track },
  track: { height: TRACK_H, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around' },
  column: { alignItems: 'center', gap: 6 },
  ring: { borderRadius: 30, borderWidth: 3, borderColor: 'transparent' },
  ringAhead: { borderColor: colors.text },
  ringWon: { borderColor: colors.winner },
  bar: { width: '100%', borderTopLeftRadius: 10, borderTopRightRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: 'center', paddingTop: 6, overflow: 'hidden' },
  barAhead: { backgroundColor: colors.accent },
  barWon: { backgroundColor: colors.winnerEdge },
  wins: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26 },
  names: { flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm },
  who: { alignItems: 'center' },
  name: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, letterSpacing: 0.4 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.lg },
  flex: { flex: 1 },
});
