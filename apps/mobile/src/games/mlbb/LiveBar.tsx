import { ChevronRight, Eye } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import { useMatchesOn, useTournaments } from '@/src/core/tournaments/api';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { PlayingNow, useLiveMatches } from '@/src/games/mlbb/live';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { PulseDot } from '@/src/ui/PulseDot';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

/**
 * What's being played or picked right now, over the whole app instead of on the Play tab (owner
 * 2026-12-19: "not actually on the play tab, but rather in general the application... and then I can
 * just click on it"). floating: big screens, the full cards in a corner over the page. Otherwise a line a
 * match under the header on every tab: who, the count or "vs", and a tap to open it (to play if it's
 * yours, to watch if not). Nothing when nothing is on.
 */
export function LiveBar({ leagueId, floating }: { leagueId: number; floating: boolean }) {
  const boot = useMlbbBootstrap(leagueId).data;
  const { me } = useSession();
  const openMatch = useOpenMatch(undefined);
  const live = useLiveMatches(leagueId).slice(0, 2);
  const at = useMatchesOn(leagueId).data ?? [];
  const tournaments = useTournaments(leagueId).data ?? [];
  if (!boot) return null;
  if (floating) return <PlayingNow leagueId={leagueId} boot={boot} />;

  const nameOf = (id: number) => boot.core.members.find((x) => x.userId === id)?.name ?? '?';
  const fillOf = (role: string | null | undefined) => roleFill(role ?? '', boot.roles.find((r) => r.name === role)?.color);
  const member = !!me && boot.core.members.some((x) => x.userId === me.id);
  const rows: { key: string; word: string; line: string; fill: string; plays: boolean; opens: boolean; open: () => void }[] = [];
  for (const { match: m } of live) {
    const plays = !!me && (me.id === m.player1Id || me.id === m.player2Id || (m.seriesId != null ? me.role === 'ADMIN' : member));
    rows.push({
      key: `l${m.id}`,
      word: 'Playing now',
      line: `${nameOf(m.player1Id)} ${m.kills1} – ${m.kills2} ${nameOf(m.player2Id)}`,
      fill: fillOf(m.role),
      plays,
      opens: plays || (m.seriesId != null && !!me),
      open: () => openMatch({ leagueId, role: m.role, left: m.player1Id, right: m.player2Id, series: m.seriesId ?? undefined }, false),
    });
  }
  // A tournament match with a player at it whose game hasn't started: they're picking.
  for (const on of at) {
    if (rows.length >= 2 || live.some((l) => l.match.seriesId === on.seriesId)) continue;
    const s = tournaments.find((t) => t.id === on.tournamentId)?.series.find((x) => x.id === on.seriesId);
    if (!s || s.winnerId != null || s.player1Id == null || s.player2Id == null) continue;
    const [p1, p2] = [s.player1Id, s.player2Id];
    rows.push({
      key: `p${s.id}`,
      word: 'Picking now',
      line: `${nameOf(p1)} vs ${nameOf(p2)}`,
      fill: fillOf(s.role),
      plays: me?.id === p1 || me?.id === p2,
      opens: !!me,
      open: () => openMatch({ leagueId, role: s.role ?? '', left: p1, right: p2, series: s.id }, false),
    });
  }
  if (rows.length === 0) return null;
  return (
    <View style={styles.strip}>
      {rows.map((r) => (
        <Pressable key={r.key} disabled={!r.opens} accessibilityRole={r.opens ? 'button' : 'text'}
          accessibilityLabel={`${r.word}: ${r.line}${!r.opens ? '' : r.plays ? '. Open your match' : '. Watch it'}`}
          onPress={r.open} style={({ pressed }) => [styles.row, { borderColor: r.fill }, pressed && styles.pressed]}>
          <PulseDot />
          <Text variant="small" style={styles.word}>{r.word}</Text>
          <Text fixed numeric numberOfLines={1} style={styles.line}>{r.line}</Text>
          {r.opens && (r.plays ? <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} /> : <Eye size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />)}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { paddingHorizontal: space.edge, paddingBottom: space.sm, gap: space.xs, backgroundColor: colors.bg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.card, borderWidth: 1, backgroundColor: colors.surface },
  word: { fontFamily: fonts.bold },
  line: { flex: 1, fontFamily: fonts.display, fontSize: 20, lineHeight: 24, letterSpacing: 0.4, color: colors.text },
  pressed: { opacity: 0.75 },
});
