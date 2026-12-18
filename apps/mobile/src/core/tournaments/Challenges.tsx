import { useRouter } from 'expo-router';
import { ChevronRight, Swords } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { isOpen, useTournaments } from '@/src/core/tournaments/api';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * Challenges that are on (owner 2026-12-18): a best of 5 between two players, a title of each on the line
 * (the holder's, and the one the challenger's Challenge card belongs to), played without cards, beside
 * whatever tournament is open. One card a Challenge: who called out whom and the two titles; tap it for its
 * page. Nothing when none is on. tournamentId: only that one, and it doesn't lead to its own page.
 */
export function Challenges({ tournamentId, style }: { tournamentId?: number; style?: object }) {
  const router = useRouter();
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const core = useLeagueCore(leagueId);
  const list = useTournaments(leagueId);
  const nameOf = (id: number | null | undefined) => core.data?.members.find((m) => m.userId === id)?.name ?? 'A player';
  const on = (list.data ?? []).filter((t) => t.format === 'challenge' && isOpen(t) && (tournamentId === undefined || t.id === tournamentId));
  if (on.length === 0) return null;

  return (
    <View style={[styles.panels, style]}>
      {on.map((t) => {
        const who = `${nameOf(t.stake?.challengerId)} challenges ${nameOf(t.defenderUserId)}`;
        const line = `Best of 5 · ${t.title} against ${t.stake?.title ?? 'a title'}`;
        const head = (
          <>
            <View style={styles.head}>
              <Swords size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />
              <Text fixed style={styles.title} numberOfLines={2}>{who}</Text>
              {tournamentId === undefined && <ChevronRight size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />}
            </View>
            <Text muted>{line}</Text>
          </>
        );
        return tournamentId === undefined ? (
          <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`${who}. ${line}. Open it`}
            onPress={() => router.push(`/tournaments/${t.id}`)} style={({ pressed }) => [styles.panel, pressed && styles.pressed]}>
            {head}
          </Pressable>
        ) : (
          <View key={t.id} style={styles.panel}>{head}</View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  panels: { gap: space.md },
  panel: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, padding: space.lg, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.text, letterSpacing: 0.5 },
  pressed: { opacity: 0.85 },
});
