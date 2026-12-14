import { useRouter } from 'expo-router';
import { Play, Trophy } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import { nextSeries, seriesLabel, useTournaments } from '@/src/core/tournaments/api';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { useSeriesPicks } from '@/src/games/mlbb/tournaments/api';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * On Play while a tournament is live (PLAN.md milestone 15, slice 2b): your next tournament match
 * (any playable one for the admin), one tap into Face-off with its players and role.
 */
export function PlayTournamentCard({ leagueId, boot }: { leagueId: number; boot: MlbbBootstrap }) {
  const router = useRouter();
  const { me } = useSession();
  const list = useTournaments(leagueId);
  const live = list.data?.find((t) => t.status === 'live');
  const picks = useSeriesPicks(leagueId, live?.id ?? null);
  if (!live || !me) return null;
  const next = nextSeries(live, me.id);
  const mine = !!next && (next.player1Id === me.id || next.player2Id === me.id);
  if (!next || !next.role || (!mine && me.role !== 'ADMIN')) return null;
  const nameOf = (id: number | null | undefined) => boot.core.members.find((m) => m.userId === id)?.name ?? 'A player';
  const line = `${nameOf(next.player1Id)} vs ${nameOf(next.player2Id)} · ${next.role} · ${seriesLabel(live, next)}`;
  // The blind pick comes first: say where you are with it.
  const [p1, p2] = picks?.[next.id] ?? [false, false];
  const mySide = next.player1Id === me.id ? p1 : next.player2Id === me.id ? p2 : null;
  const step = p1 && p2 ? 'Both heroes in' : mySide === false ? 'Pick your hero' : mySide === true ? 'Waiting for their pick' : 'Picking heroes';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${mine ? 'Your tournament match' : 'Tournament match'}, ${live.title}: ${line}. Go to Face-off`}
      onPress={() =>
        router.push({
          pathname: '/face-off',
          params: { leagueId: String(leagueId), role: next.role ?? '', left: String(next.player1Id), right: String(next.player2Id), series: String(next.id) },
        })
      }
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <Trophy size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />
      <View style={styles.flex}>
        <Text variant="small" muted numberOfLines={1}>
          {`${mine ? 'Your tournament match' : 'Tournament match'} · ${step}`}
        </Text>
        <Text variant="label" numberOfLines={1}>
          {line}
        </Text>
      </View>
      <View style={styles.play}>
        <Play size={14} strokeWidth={2.5} color={colors.onAccent} fill={colors.onAccent} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginHorizontal: space.edge,
    marginTop: space.sm,
    padding: space.md,
    borderRadius: radius.surface,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.surfaceRaised },
  flex: { flex: 1 },
  play: { width: 32, height: 32, borderRadius: radius.full, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
});
