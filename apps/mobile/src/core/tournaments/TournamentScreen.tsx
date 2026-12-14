import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Check, ChevronLeft, Crown } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiMessage } from '@/src/core/apiError';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { entriesOpen, FORMAT_NAMES, useTournamentAction, useTournaments, when, type Tournament } from '@/src/core/tournaments/api';
import { BracketView } from '@/src/core/tournaments/BracketView';
import { gameModules } from '@/src/games/registry';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Group, Row } from '@/src/ui/List';
import { IconButton } from '@/src/ui/IconButton';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

const STATUS: Record<string, string> = { announced: 'Entries open', live: 'Live', finished: 'Finished', cancelled: 'Cancelled' };

/**
 * One tournament, as a page (PLAN.md 8.7): its title, who defends it, who's in, and the next step.
 * Players join or leave while entries are open; the admin starts it, crowns the champion or cancels.
 */
export function TournamentScreen({ id }: { id: number }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const list = useTournaments(leagueId);
  const core = useLeagueCore(leagueId);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/events'));

  const t = list.data?.find((x) => x.id === id);
  const top = (
    <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
      <IconButton icon={ChevronLeft} label="Back" onPress={back} />
    </View>
  );
  if (!leagueId || list.isPending) return <View style={styles.root}>{top}<StateView loading /></View>;
  if (!t) return <View style={styles.root}>{top}<StateView message="This tournament isn't in this league." /></View>;

  const nameOf = (uid: number | null | undefined) => core.data?.members.find((m) => m.userId === uid)?.name ?? 'A player';

  return (
    <View style={styles.root}>
      {top}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.section }]}>
        <View style={styles.hero}>
          <Text variant="small" muted>
            {`${FORMAT_NAMES[t.format] ?? t.format} · ${STATUS[t.status] ?? t.status}`}
          </Text>
          <Text fixed accessibilityRole="header" style={styles.title}>
            {t.title}
          </Text>
          {t.status !== 'finished' && (
          <View style={styles.line}>
            <Crown size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
            <Text muted={!t.defenderUserId}>
              {t.defenderUserId ? `${nameOf(t.defenderUserId)} defends it` : 'A new title'}
            </Text>
          </View>
          )}
        </View>

        {t.status === 'finished' && (
          <View style={styles.champion}>
            <Text variant="small" muted>
              Champion
            </Text>
            <Text fixed style={styles.championName}>{`♛ ${nameOf(t.championUserId)}`}</Text>
            <Text muted>
              {t.defenderUserId === t.championUserId
                ? 'Defended the title.'
                : t.defenderUserId
                  ? `Took the title from ${nameOf(t.defenderUserId)}.`
                  : 'First to hold this title in the league.'}
            </Text>
          </View>
        )}

        {(() => {
          const Panel = current ? gameModules[current.gameId]?.TournamentPanel : undefined;
          return Panel && leagueId ? <Panel leagueId={leagueId} tournament={t} myId={me?.id ?? null} /> : null;
        })()}

        {t.series.length > 0 && (
          <BracketView tournament={t} leagueId={leagueId} nameOf={nameOf} roles={core.data?.game.definition.defaultRoles ?? []}
            myId={me?.id ?? null} isAdmin={me?.role === 'ADMIN'} />
        )}

        {t.status === 'announced' && (
          <Text muted>
            {t.format === 'climb' ? 'Seeds first, then climb the ladder to seed 1.' : 'Everyone plays everyone; most wins takes it.'}
          </Text>
        )}

        <Group>
          <Row label={`Entries close ${when(t.joinBy)}`}>
            <Text style={styles.flex}>Entries close</Text>
            <Text muted>{when(t.joinBy)}</Text>
          </Row>
          {t.startsAt && (
            <Row divider label={`Starts ${when(t.startsAt)}`}>
              <Text style={styles.flex}>Starts</Text>
              <Text muted>{when(t.startsAt)}</Text>
            </Row>
          )}
        </Group>

        <Group title={`Who's in · ${t.entries.length}`}>
          {t.entries.length === 0 ? (
            <Row>
              <Text muted>Nobody yet.</Text>
            </Row>
          ) : (
            t.entries.map((e, i) => (
              <Row key={e.userId} divider={i > 0} label={nameOf(e.userId)}>
                <Text style={styles.flex}>{nameOf(e.userId)}</Text>
                {e.userId === t.defenderUserId && <Text variant="small" muted>Defending</Text>}
                {e.userId === t.championUserId && <Text variant="label" color={colors.winner}>♛</Text>}
              </Row>
            ))
          )}
        </Group>

        <Actions tournament={t} leagueId={leagueId} nameOf={nameOf} isAdmin={me?.role === 'ADMIN'} myId={me?.id ?? null}
          isMember={!!me && !!core.data?.members.some((m) => m.userId === me.id && m.active)} />
      </ScrollView>
    </View>
  );
}

function Actions({
  tournament: t,
  leagueId,
  nameOf,
  isAdmin,
  myId,
  isMember,
}: {
  tournament: Tournament;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  isAdmin: boolean;
  myId: number | null;
  isMember: boolean;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const act = useTournamentAction(leagueId);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [crowning, setCrowning] = useState<boolean>(false);
  const [champion, setChampion] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState<boolean>(false);
  const joined = myId !== null && t.entries.some((e) => e.userId === myId);

  const run = async (key: string, fn: () => Promise<string | null>, done?: string) => {
    setBusy(key);
    setError(null);
    const message = await fn();
    setBusy(null);
    if (message) setError(message);
    else if (done) toast.show({ message: done });
  };

  const crown = () =>
    run(
      'crown',
      async () => {
        const r = await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/crown', {
          params: { path: { leagueId, id: t.id } },
          body: { championId: champion! },
        });
        await queryClient.invalidateQueries({ queryKey: ['tournaments', leagueId] });
        await queryClient.invalidateQueries({ queryKey: ['titles', leagueId] });
        return r.response.ok ? null : apiMessage(r.error, "Couldn't crown the champion.");
      },
      `${nameOf(champion)} wins ${t.title}.`,
    );

  const buttons: ReactNode[] = [];
  if (isMember && entriesOpen(t)) {
    buttons.push(
      <Button key="join" title={joined ? 'Leave' : "I'm in"} kind={joined ? 'quiet' : 'primary'} busy={busy === 'join'}
        onPress={() => run('join', () => act(t.id, joined ? 'leave' : 'join'))} />,
    );
  }
  if (isAdmin && t.status === 'announced') {
    buttons.push(
      <Button key="start" title="Start the tournament" kind={buttons.length ? 'quiet' : 'primary'} busy={busy === 'start'}
        disabled={t.entries.length < 2} onPress={() => run('start', () => act(t.id, 'start'), 'Started. Entries are closed.')} />,
    );
  }
  if (isAdmin && t.status === 'live' && !crowning) {
    buttons.push(<Button key="crown" title="Crown the champion" onPress={() => setCrowning(true)} />);
  }

  return (
    <View style={styles.actions}>
      {isAdmin && t.status === 'announced' && t.entries.length < 2 && (
        <Text variant="small" muted>
          Two players need to be in before it can start.
        </Text>
      )}

      {crowning && t.status === 'live' && (
        <Group title="Who won?">
          {t.entries.map((e, i) => (
            <Pressable key={e.userId} accessibilityRole="radio" accessibilityLabel={nameOf(e.userId)} accessibilityState={{ checked: champion === e.userId }}
              onPress={() => setChampion(e.userId)} style={({ pressed }) => [styles.choice, i > 0 && styles.divider, pressed && styles.pressed]}>
              <Text style={styles.flex}>{nameOf(e.userId)}</Text>
              {champion === e.userId && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
            </Pressable>
          ))}
        </Group>
      )}
      {crowning && t.status === 'live' && (
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button title="Not yet" kind="quiet" onPress={() => { setCrowning(false); setChampion(null); }} />
          </View>
          <View style={styles.flex}>
            <Button title={champion ? `Crown ${nameOf(champion)}` : 'Pick the winner'} disabled={!champion} busy={busy === 'crown'} onPress={crown} />
          </View>
        </View>
      )}

      {buttons}

      {isAdmin && (t.status === 'announced' || t.status === 'live') && !cancelling && (
        <Button title="Cancel the tournament" kind="danger" onPress={() => setCancelling(true)} />
      )}
      {cancelling && (
        <View style={styles.confirm}>
          <Text>Cancel it? Nobody wins the title, and it stays as it is.</Text>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button title="Keep it" kind="quiet" onPress={() => setCancelling(false)} />
            </View>
            <View style={styles.flex}>
              <Button title="Cancel it" kind="danger" busy={busy === 'cancel'}
                onPress={() => run('cancel', async () => { const m = await act(t.id, 'cancel'); if (!m) setCancelling(false); return m; }, 'Tournament cancelled.')} />
            </View>
          </View>
        </View>
      )}

      {error && <Text color={colors.danger}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { paddingHorizontal: space.sm, minHeight: space.touch },
  content: { paddingHorizontal: space.edge, gap: space.section },
  hero: { gap: space.xs },
  title: { fontFamily: fonts.display, fontSize: 52, lineHeight: 54, color: colors.text, letterSpacing: 0.5 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  champion: { gap: space.xs, padding: space.lg, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.winnerEdge, backgroundColor: colors.winnerTint },
  championName: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, color: colors.winner },
  flex: { flex: 1 },
  actions: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  choice: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surfaceRaised },
  confirm: { gap: space.sm, padding: space.lg, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
});
