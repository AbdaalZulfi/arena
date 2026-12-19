import { Play, Trophy } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import { seriesLabel, useTournaments } from '@/src/core/tournaments/api';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { MatchReveal } from '@/src/games/mlbb/tournaments/MatchReveal';
import { useLiveMatches } from '@/src/games/mlbb/live';
import { useSeriesPicks } from '@/src/games/mlbb/tournaments/api';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * On Play while a tournament is live (PLAN.md milestone 15): only a match that's ready to play, both
 * heroes in (user decision 2026-12-14). One tap into Face-off with its players, role and heroes.
 */
export function PlayTournamentCard({ leagueId, boot }: { leagueId: number; boot: MlbbBootstrap }) {
  const openMatch = useOpenMatch(MatchReveal);
  const { me } = useSession();
  const list = useTournaments(leagueId);
  // A Challenge can be live beside the tournament: yours first, then the tournament.
  const lives = list.data?.filter((t) => t.status === 'live') ?? [];
  const live = lives.find((t) => !!me && t.series.some((s) => s.winnerId == null && (s.player1Id === me.id || s.player2Id === me.id)))
    ?? lives.find((t) => t.format !== 'challenge') ?? lives[0];
  const picks = useSeriesPicks(leagueId, live?.id ?? null);
  const playing = useLiveMatches(leagueId).map((l) => l.match);
  if (!live || !me || !picks) return null;
  // You're in a match: Playing now has it, and the next one can wait.
  if (playing.some((m) => m.player1Id === me.id || m.player2Id === me.id)) return null;
  // Only a match that's ready (user decision 2026-12-14): both heroes in, so a tap goes straight to
  // the match. Yours first, in round order; the admin also sees anyone else's ready match.
  const ready = live.series
    .filter((s) => s.winnerId == null && s.role != null && s.player1Id != null && s.player2Id != null)
    .filter((s) => picks[s.id]?.[0] && picks[s.id]?.[1])
    .filter((s) => !playing.some((m) => m.seriesId === s.id))
    .sort((x, y) => x.round - y.round || x.slot - y.slot);
  const isMine = (s: (typeof ready)[number]) => s.player1Id === me.id || s.player2Id === me.id;
  const next = ready.find(isMine) ?? (me.role === 'ADMIN' ? ready[0] : undefined);
  if (!next) return null;
  const mine = isMine(next);
  const nameOf = (id: number | null | undefined) => boot.core.members.find((m) => m.userId === id)?.name ?? 'A player';
  const line = `${nameOf(next.player1Id)} vs ${nameOf(next.player2Id)} · ${next.role} · ${seriesLabel(live, next)}`;
  const step = 'Both heroes in. Play it.';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${mine ? 'Your tournament match' : 'Tournament match'}, ${live.title}: ${line}. Go to Face-off`}
      onPress={() =>
        openMatch({ leagueId, role: next.role ?? '', left: next.player1Id!, right: next.player2Id!, series: next.id }, true)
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
