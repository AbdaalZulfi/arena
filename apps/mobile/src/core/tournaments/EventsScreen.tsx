import { useRouter } from 'expo-router';
import { History, Plus, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { useHeaderSlot } from '@/src/core/shell/HeaderSlot';
import { isOpen, nextUpLine, useNextTournament, useTitleHolds, useTournaments } from '@/src/core/tournaments/api';
import { useLeagueRefresh } from '@/src/core/league/useLeagueRefresh';
import { EventsWide } from '@/src/core/tournaments/EventsWide';
import { HallOfFame } from '@/src/core/tournaments/HallOfFame';
import { NextCountdown } from '@/src/core/tournaments/NextCountdown';
import { OpenTournament, WonTournament } from '@/src/core/tournaments/TournamentCard';
import { Challenges } from '@/src/core/tournaments/Challenges';
import { useLayout } from '@/src/theme/layout';
import { colors, radius, space } from '@/src/theme/tokens';
import { EmptyState } from '@/src/ui/EmptyState';
import { IconButton } from '@/src/ui/IconButton';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

/**
 * Events (PLAN.md 8.7): two tabs, the tournament that's on (its title, the defender, who's in, Join)
 * and the Hall of Fame (legends, the titles held now, the champions). Past tournaments open from the history icon; the admin announces from the empty state.
 * Tablets and desktops: no tabs, everything on the page (EventsWide), and the admin's + in the header.
 */
export function EventsScreen() {
  const router = useRouter();
  const { me } = useSession();
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const core = useLeagueCore(leagueId);
  const list = useTournaments(leagueId);
  const next = useNextTournament(leagueId);
  const holds = useTitleHolds(leagueId);
  const refresh = useLeagueRefresh(leagueId, current?.gameId);
  const admin = me?.role === 'ADMIN';
  const [tab, setTab] = useState<'tournament' | 'hall'>('tournament');
  const { wide } = useLayout();

  // Wide screens show the page's title in the header and the past tournaments on the page.
  useHeaderSlot(
    wide
      ? { subtitle: null, actions: admin ? <IconButton icon={Plus} label="New tournament" onPress={() => router.push('/tournaments/new')} /> : undefined }
      : {
          subtitle: 'Events',
          actions: <IconButton icon={History} label="Past tournaments" onPress={() => router.push('/tournaments/past')} />,
        },
    [admin, wide],
  );

  if (!leagueId || list.isPending) return <StateView loading />;
  if (list.isError) return <StateView message="Couldn't load the tournaments." action={{ label: 'Try again', onPress: () => void list.refetch() }} />;

  const nameOf = (id: number | null | undefined) => core.data?.members.find((m) => m.userId === id)?.name ?? 'A player';
  // The tournament that's on. A Challenge runs beside it and has its own card above (owner 2026-12-18).
  const open = list.data.find((t) => isOpen(t) && t.format !== 'challenge') ?? null;
  const nextUp = open ? null : nextUpLine(next.data?.kind);
  // While none is on: a clock to when Arena announces the next one.
  const countdown = !open && next.data?.at ? <NextCountdown next={next.data} leagueId={leagueId} gameId={current?.gameId} nameOf={nameOf} myId={me?.id ?? null} isAdmin={admin} /> : null;
  // For a few days after it ends, Events celebrates the champion (user decision 2026-12-14).
  const champion =
    list.data
      .filter((t) => t.status === 'finished' && t.championUserId != null && t.endedAt)
      .sort((a, b) => Date.parse(b.endedAt!) - Date.parse(a.endedAt!))
      .find((t) => Date.now() - Date.parse(t.endedAt!) < CHAMPION_DAYS * 86_400_000) ?? null;
  const memberIds = new Set((core.data?.members ?? []).filter((m) => m.active).map((m) => m.userId));

  if (wide) {
    return (
      <EventsWide leagueId={leagueId} gameId={current?.gameId} tournaments={list.data} holds={holds.data ?? []} members={core.data?.members ?? []}
        open={open} champion={champion} nextUp={nextUp} next={!open && next.data?.at ? next.data : null} myId={me?.id ?? null} isAdmin={admin}
        canJoin={!!me && memberIds.has(me.id)} nameOf={nameOf} refresh={refresh} />
    );
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={refresh}>
      <View style={styles.tabs} accessibilityRole="tablist">
        {(['tournament', 'hall'] as const).map((k) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)}
            style={[styles.tab, tab === k && styles.tabOn]}>
            <Text variant="label" color={tab === k ? colors.text : colors.textMuted}>
              {k === 'tournament' ? 'Tournament' : 'Hall of Fame'}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'tournament' && <Challenges style={styles.challenges} />}
      {tab === 'hall' ? (
        <HallOfFame members={core.data?.members ?? []} holds={holds.data ?? []}
          tournaments={list.data} myId={me?.id ?? null} />
      ) : open ? (
        <OpenTournament tournament={open} leagueId={leagueId} gameId={current?.gameId} nameOf={nameOf} canJoin={!!me && memberIds.has(me.id)}
          myId={me?.id ?? null} isAdmin={admin} />
      ) : champion ? (
        <View style={styles.stack}>
          <WonTournament tournament={champion} leagueId={leagueId} gameId={current?.gameId} nameOf={nameOf} />
          {countdown ?? (nextUp && <Text variant="small" muted style={styles.nextUp}>{nextUp}</Text>)}
        </View>
      ) : countdown ? (
        countdown
      ) : (
        <>
        <EmptyState
          icon={Trophy}
          title="No tournament on"
          body={admin ? 'Announce one and the app draws the title you all play for.' : 'When one is announced, the title you play for shows up here.'}
          action={admin ? { label: 'New tournament', onPress: () => router.push('/tournaments/new') } : undefined}
        />
        {nextUp && <Text variant="small" muted style={styles.nextUp}>{nextUp}</Text>}
        </>
      )}

    </ScrollView>
  );
}

const CHAMPION_DAYS = 3;

const styles = StyleSheet.create({
  challenges: { marginBottom: space.lg },
  nextUp: { textAlign: 'center', marginTop: space.md },
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.edge, gap: space.section, paddingBottom: space.section * 2 },
  tabs: { flexDirection: 'row', gap: space.xs, padding: space.xs, borderRadius: radius.surface, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: radius.control },
  tabOn: { backgroundColor: colors.surfaceRaised },
  stack: { gap: space.lg },
});
