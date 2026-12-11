import { currentStreak, formatWinPct, type PlayerLine, type StatsMatch } from '@arena/shared';
import { Flame } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { useUiScale } from '@/src/theme/scale';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const MIN_STREAK = 2;
/** Step heights for 1st, 2nd, 3rd (before the window scale). */
const STEP = [92, 64, 46];
const ORDINAL = ['1st', '2nd', '3rd'];

interface Props {
  /** The top three of the standings (fewer when the league is smaller), in rank order. */
  rows: PlayerLine[];
  matches: StatsMatch[];
  leaderId: number | null;
  nameOf: (id: number) => string;
  /** The player's signature hero this season, for their face. */
  faceOf: (id: number) => MlbbBootstrap['heroes'][number] | null;
  roles: MlbbBootstrap['roles'];
  onOpen: (userId: number) => void;
}

/**
 * The top of the standings as a podium (PLAN.md 8.4): 2nd, 1st, 3rd from left to right, on solid
 * steps that touch, each with a lit top face and its place number set into it. A player stands on
 * their step: their face (the portrait of the hero they pick most), name, win rate. The leader is larger, amber-ringed and crowned, and only
 * their step's top face is amber. Tapping a spot opens that player's sheet.
 */
export function Podium({ rows, matches, leaderId, nameOf, faceOf, roles, onOpen }: Props) {
  const s = useUiScale();
  const order = [1, 0, 2].filter((i) => i < rows.length);
  return (
    <View style={styles.root}>
      {order.map((rank) => {
        const r = rows[rank]!;
        const first = rank === 0;
        const crowned = first && leaderId === r.userId;
        const streak = currentStreak(matches, r.userId);
        const avatar = Math.round((first ? 64 : 50) * s);
        const name = nameOf(r.userId);
        return (
          <Pressable
            key={r.userId}
            accessibilityRole="button"
            accessibilityLabel={`${ORDINAL[rank]}, ${name}, ${formatWinPct(r.wins, r.played)} win rate${streak >= MIN_STREAK ? `, won the last ${streak}` : ''}. Open ${name}'s stats`}
            onPress={() => onOpen(r.userId)}
            style={({ pressed }) => [styles.spot, pressed && styles.pressed]}>
            <View style={styles.stand}>
              <Text style={[styles.crown, { opacity: crowned ? 1 : 0 }]} color={colors.winner}>
                ♛
              </Text>
              <View style={styles.avatar}>
                <PlayerFace name={name} hero={faceOf(r.userId)} roles={roles} size={avatar} crowned={crowned} />
                {streak >= MIN_STREAK && (
                  <View style={styles.fire}>
                    <Flame size={11} strokeWidth={2.5} color={colors.winner} />
                    <Text fixed numeric style={styles.fireCount}>
                      {streak}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={styles.name} numberOfLines={1}>
                {name}
              </Text>
              <Text numeric style={[styles.pct, first && styles.pctFirst]}>
                {formatWinPct(r.wins, r.played)}
              </Text>
            </View>
            <View style={[styles.step, { height: Math.round(STEP[rank]! * s) }]}>
              <View style={[styles.face, crowned && styles.faceCrowned]} />
              <Text numeric style={[styles.place, first && styles.placeFirst]}>
                {rank + 1}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: space.md, paddingTop: space.xs },
  spot: { flex: 1 },
  pressed: { opacity: 0.75 },
  stand: { alignItems: 'center', paddingHorizontal: 2, paddingBottom: space.sm },
  crown: { fontSize: 20, lineHeight: 24 },
  avatar: { marginBottom: space.sm },
  fire: {
    // Out on the corner, so it covers as little of the face as possible on small circles.
    position: 'absolute',
    right: -12,
    bottom: -6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    paddingHorizontal: 5,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fireCount: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, color: colors.text },
  name: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, maxWidth: '100%' },
  pct: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  pctFirst: { fontFamily: fonts.bold, color: colors.text },
  step: {
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 1,
    overflow: 'hidden',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    backgroundColor: colors.surfaceRaised,
  },
  face: { position: 'absolute', top: 0, left: 0, right: 0, height: 4, backgroundColor: colors.track },
  faceCrowned: { backgroundColor: colors.winner },
  place: { fontFamily: fonts.extraBold, fontSize: 28, lineHeight: 32, color: colors.track },
  placeFirst: { fontSize: 40, lineHeight: 46, color: colors.textMuted },
});
