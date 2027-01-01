import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Check, Swords } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { isOpen, usePickStake, useTournaments, type Tournament } from '@/src/core/tournaments/api';
import { CardAction, CardNote, TournamentCard } from '@/src/core/tournaments/TournamentCard';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

/**
 * Challenges that are on (owner 2026-12-18): a best of 5 between two players, a title of each on the line,
 * played without cards, beside whatever tournament is open. One card a Challenge: who called out whom and
 * the two titles; tap it for its page. While it waits for its second title, its holder picks which of the
 * challenger's titles they play for, in a bottom sheet. Nothing when none is on. tournamentId: only that
 * one, and it doesn't lead to its own page.
 */
export function Challenges({ tournamentId, style }: { tournamentId?: number; style?: object }) {
  const router = useRouter();
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const core = useLeagueCore(leagueId);
  const { me } = useSession();
  const list = useTournaments(leagueId);
  const sheet = useRef<BottomSheetModal>(null);
  const [picking, setPicking] = useState<Tournament | null>(null);
  const nameOf = (id: number | null | undefined) => core.data?.members.find((m) => m.userId === id)?.name ?? 'A player';
  const on = (list.data ?? []).filter((t) => t.format === 'challenge' && isOpen(t) && (tournamentId === undefined || t.id === tournamentId));
  if (leagueId === null || on.length === 0) return null;
  const pick = (t: Tournament) => {
    setPicking(t);
    sheet.current?.present();
  };

  return (
    <View style={[styles.panels, style]}>
      {on.map((t) => {
        const challenger = t.stake?.challengerId;
        const waiting = t.status === 'announced' && t.stake?.titleId == null;
        const mine = !!me && me.id === t.defenderUserId;
        const line = waiting
          ? mine ? `For ${t.title}. Pick one of ${nameOf(challenger)}'s titles.` : `For ${t.title}. Waiting for ${nameOf(t.defenderUserId)} to pick.`
          : `Best of 5 · ${t.title} against ${t.stake?.title ?? 'a title'}`;
        // On Events it's a card like the tournament's own (owner 2027-01-01): the two belts, both titles, the two players.
        if (tournamentId === undefined) {
          const [one, two] = [nameOf(challenger), nameOf(t.defenderUserId)];
          const sides = [challenger, t.defenderUserId].filter((id): id is number => id != null);
          return (
            <TournamentCard key={t.id} format={t.format} live={t.status === 'live'} leagueId={leagueId} gameId={current?.gameId} nameOf={nameOf} faces={sides}
              lines={t.stake?.title ? [t.title, `vs ${t.stake.title}`] : [t.title]} who={`${one} challenges ${two}`}
              corner="Best of 5"
              label={`${one} challenges ${two}. ${line}${waiting ? '' : '. Open it'}`} onOpen={waiting ? undefined : () => router.push(`/tournaments/${t.id}`)}
              action={
                waiting ? (mine ? <CardAction label="Pick" onPress={() => pick(t)} /> : <CardNote>Waiting</CardNote>) : <CardAction label="Open" onPress={() => router.push(`/tournaments/${t.id}`)} />
              } />
          );
        }
        return (
          <View key={t.id} style={styles.panel}>
            <View style={styles.head}>
              <Swords size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />
              <Text fixed style={styles.title} numberOfLines={2}>{`${nameOf(challenger)} challenges ${nameOf(t.defenderUserId)}`}</Text>
            </View>
            <Text muted>{line}</Text>
            {waiting && mine && <Button title="Pick" onPress={() => pick(t)} />}
          </View>
        );
      })}
      <StakeSheet ref={sheet} leagueId={leagueId} tournament={picking} challengerName={nameOf(picking?.stake?.challengerId)} />
    </View>
  );
}

/** The holder picks which of the challenger's titles they play for: one tap, then Pick in the footer. */
function StakeSheet({ ref, leagueId, tournament, challengerName }: {
  ref: React.RefObject<BottomSheetModal | null>;
  leagueId: number;
  tournament: Tournament | null;
  challengerName: string;
}) {
  const pick = usePickStake(leagueId);
  const [titleId, setTitleId] = useState<number | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const choices = tournament?.stake?.choices ?? [];

  const go = async () => {
    if (!tournament || titleId === null) return;
    setBusy(true);
    setError(null);
    const failed = await pick(tournament.id, titleId);
    setBusy(false);
    if (failed) {
      setError(failed);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    ref.current?.dismiss();
  };

  return (
    <Sheet ref={ref} title={`${challengerName}'s titles`}
      onDismiss={() => {
        setTitleId(null);
        setError(null);
      }}
      footer={<Button title="Pick" disabled={titleId === null} busy={busy} onPress={() => void go()} />}>
      {choices.map((c) => (
        <Pressable key={c.titleId} accessibilityRole="radio" accessibilityState={{ checked: titleId === c.titleId }} accessibilityLabel={c.title}
          onPress={() => {
            setTitleId(c.titleId);
            Haptics.selectionAsync().catch(() => undefined);
          }}
          style={({ pressed }) => [styles.row, titleId === c.titleId && styles.rowOn, pressed && styles.pressed]}>
          <Text variant="subheading" style={styles.flex}>{c.title}</Text>
          {titleId === c.titleId && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
        </Pressable>
      ))}
      {error && <Text color={colors.danger}>{error}</Text>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  panels: { gap: space.md },
  panel: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, padding: space.lg, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.text, letterSpacing: 0.5 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: space.md, borderRadius: radius.control, borderWidth: 1, borderColor: 'transparent' },
  rowOn: { borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
});
