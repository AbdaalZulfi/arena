import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Check, ChevronLeft, ChevronRight, CircleX, Crown } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiMessage } from '@/src/core/apiError';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { entriesOpen, FORMAT_NAMES, nextSeries, seriesLabel, table, useTournamentAction, useTournaments, when, type Tournament } from '@/src/core/tournaments/api';
import { BracketView } from '@/src/core/tournaments/BracketView';
import { StandingsRows } from '@/src/core/tournaments/Standings';
import { readinessLine, useReadiness } from '@/src/core/tournaments/readiness';
import { gameModules } from '@/src/games/registry';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Group, Row } from '@/src/ui/List';
import { IconButton } from '@/src/ui/IconButton';
import { Sheet } from '@/src/ui/Sheet';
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
  const [tab, setTab] = useState<'overview' | 'rounds'>('overview');

  const t = list.data?.find((x) => x.id === id);
  const cancelSheet = useRef<BottomSheetModal>(null);
  const act = useTournamentAction(leagueId ?? 0);
  const toast = useToast();
  const [cancelBusy, setCancelBusy] = useState<boolean>(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const { ready, step } = useReadiness(current?.gameId, leagueId ?? 0, t?.status === 'live' ? t.id : null);
  const canCancel = !!t && me?.role === 'ADMIN' && (t.status === 'announced' || t.status === 'live');
  const cancel = async () => {
    if (!t) return;
    setCancelBusy(true);
    setCancelError(null);
    const message = await act(t.id, 'cancel');
    setCancelBusy(false);
    if (message) return setCancelError(message);
    cancelSheet.current?.dismiss();
    toast.show({ message: 'Tournament cancelled.' });
  };
  const top = (
    <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
      <IconButton icon={ChevronLeft} label="Back" onPress={back} />
      <View style={styles.flex} />
      {canCancel && <IconButton icon={CircleX} label="Cancel the tournament" color={colors.danger} onPress={() => cancelSheet.current?.present()} />}
    </View>
  );
  if (!leagueId || list.isPending) return <View style={styles.root}>{top}<StateView loading /></View>;
  if (!t) return <View style={styles.root}>{top}<StateView message="This tournament isn't in this league." /></View>;

  const nameOf = (uid: number | null | undefined) => core.data?.members.find((m) => m.userId === uid)?.name ?? 'A player';
  const hasRounds = t.series.length > 0;
  const showRounds = hasRounds && tab === 'rounds';
  const Panel = current ? gameModules[current.gameId]?.TournamentPanel : undefined;
  const played = t.series.filter((x) => x.winnerId != null).length;
  const next = nextSeries(t, me?.id ?? null);
  const nextLine = next && step ? readinessLine(next, ready, step.done, nameOf) : null;
  const records = table(t, ['round_robin', 'qualifier', 'climb', 'decider']);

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
              <Text muted={!t.defenderUserId}>{t.defenderUserId ? `${nameOf(t.defenderUserId)} defends it` : 'A new title'}</Text>
            </View>
          )}
        </View>

        {hasRounds && (
          <View style={styles.tabs} accessibilityRole="tablist">
            {(['overview', 'rounds'] as const).map((k) => (
              <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)}
                style={[styles.tab, tab === k && styles.tabOn]}>
                <Text variant="label" color={tab === k ? colors.text : colors.textMuted}>
                  {k === 'overview' ? 'Overview' : `Rounds · ${played}/${t.series.length}`}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {showRounds ? (
          <BracketView tournament={t} leagueId={leagueId} gameId={current?.gameId} nameOf={nameOf} roles={core.data?.game.definition.defaultRoles ?? []}
            myId={me?.id ?? null} isAdmin={me?.role === 'ADMIN'} />
        ) : (
          <>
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

            {t.status === 'live' && next && (
              <Pressable accessibilityRole="button" accessibilityLabel={`Next: ${nameOf(next.player1Id)} vs ${nameOf(next.player2Id)}. See the rounds`}
                onPress={() => setTab('rounds')} style={({ pressed }) => [styles.nextCard, pressed && styles.pressed]}>
                <View style={styles.flex}>
                  <Text variant="small" muted>{`Up next · ${seriesLabel(t, next)}${next.role ? ` · ${next.role}` : ''}`}</Text>
                  <Text variant="subheading">{`${nameOf(next.player1Id)} vs ${nameOf(next.player2Id)}`}</Text>
                  {nextLine && (
                    <Text variant="small" muted numberOfLines={1}>
                      {nextLine}
                    </Text>
                  )}
                </View>
                <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
              </Pressable>
            )}

            {Panel && <Panel leagueId={leagueId} tournament={t} myId={me?.id ?? null} />}

            <HowItWorks format={t.format} players={t.entries.length} />

            <Group title={`Players · ${t.entries.length}`}>
              {t.entries.length === 0 ? (
                <Row>
                  <Text muted>Nobody yet.</Text>
                </Row>
              ) : (
                hasRounds ? (
                  <StandingsRows t={t} rows={records} nameOf={nameOf} />
                ) : (
                t.entries.map((e) => e.userId).map((uid, i) => {
                  return (
                    <Row key={uid} divider={i > 0} label={nameOf(uid)}>
                      <Text style={styles.flex}>{nameOf(uid)}</Text>
                      {uid === t.defenderUserId && <Text variant="small" muted>Defending</Text>}
                      {uid === t.championUserId && <Text variant="label" color={colors.winner}>♛</Text>}
                    </Row>
                  );
                })
                )
              )}
            </Group>

            {t.status === 'announced' && (
              <Group>
                <Row label={`Starts ${when(t.joinBy)}`}>
                  <Text style={styles.flex}>Starts</Text>
                  <Text muted>{when(t.joinBy)}</Text>
                </Row>
              </Group>
            )}

            <Actions tournament={t} leagueId={leagueId} nameOf={nameOf} isAdmin={me?.role === 'ADMIN'} myId={me?.id ?? null}
              isMember={!!me && !!core.data?.members.some((m) => m.userId === me.id && m.active)} />
          </>
        )}
      </ScrollView>

      <Sheet ref={cancelSheet} title="Cancel the tournament?">
        <Text muted>Nobody wins {t.title}. It stays as it is.</Text>
        {cancelError && <Text color={colors.danger}>{cancelError}</Text>}
        <Button title="Cancel it" kind="danger" busy={cancelBusy} onPress={cancel} />
      </Sheet>
    </View>
  );
}

const STEPS: Record<string, string[]> = {
  climb: [
    'Qualifier: everyone plays everyone, one game each.',
    'The table sets the seeds.',
    'The lowest seed climbs: best of 3 a rung.',
    'Seed 1 waits at the top, 1–0 up. Win the final, take the title.',
  ],
  round_robin: [
    'Everyone plays everyone, one game each.',
    'Every round has its own role.',
    'Most wins takes the title.',
    'Level at the top? One game decides it.',
  ],
};

/** The format in a few numbered one-liners (user decision 2026-12-14: no long explanations). */
function HowItWorks({ format, players }: { format: string; players: number }) {
  // With exactly 3 players The Climb's qualifier goes round twice (PLAN.md 3.9).
  const steps = (STEPS[format] ?? []).map((step, i) =>
    format === 'climb' && i === 0 && players === 3 ? 'Qualifier: everyone plays everyone twice, one game each.' : step,
  );
  if (steps.length === 0) return null;
  return (
    <Group title="How it works">
      {steps.map((step, i) => (
        <Row key={step} divider={i > 0} label={`${i + 1}. ${step}`}>
          <Text fixed style={styles.step}>
            {i + 1}
          </Text>
          <Text style={styles.flex}>{step}</Text>
        </Row>
      ))}
    </Group>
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
  if (isMember && entriesOpen(t) && myId !== null && myId === t.defenderUserId) {
    buttons.push(
      <Text key="defend" muted>
        You hold this title, so you're in. Defend it.
      </Text>,
    );
  } else if (isMember && entriesOpen(t)) {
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
          Starts on its own then, with 2+ players. Start it now once two are in.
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


      {error && <Text color={colors.danger}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, minHeight: space.touch },
  content: { paddingHorizontal: space.edge, gap: space.section },
  hero: { gap: space.xs },
  title: { fontFamily: fonts.display, fontSize: 52, lineHeight: 54, color: colors.text, letterSpacing: 0.5 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  champion: { gap: space.xs, padding: space.lg, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.winnerEdge, backgroundColor: colors.winnerTint },
  championName: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, color: colors.winner },
  flex: { flex: 1 },
  tabs: { flexDirection: 'row', gap: space.xs, padding: space.xs, borderRadius: radius.surface, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: radius.control },
  tabOn: { backgroundColor: colors.surfaceRaised },
  nextCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  step: { width: 18, fontFamily: fonts.display, fontSize: 22, color: colors.textMuted },
  actions: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  choice: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surfaceRaised },
  confirm: { gap: space.sm, padding: space.lg, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
});
