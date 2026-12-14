import { useRouter } from 'expo-router';
import { Crown, Plus, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { useHeaderSlot } from '@/src/core/shell/HeaderSlot';
import {
  entriesOpen,
  FORMAT_NAMES,
  isOpen,
  nextSeries,
  month,
  useTitleHolds,
  useTournamentAction,
  useTournaments,
  when,
  type Tournament,
} from '@/src/core/tournaments/api';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { EmptyState } from '@/src/ui/EmptyState';
import { IconButton } from '@/src/ui/IconButton';
import { Group, Row } from '@/src/ui/List';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

/**
 * Events (PLAN.md 8.7): the tournament that's on (its title, the defender, who's in, Join), the
 * titles and who holds them, and past tournaments. The admin announces one from the header.
 */
export function EventsScreen() {
  const router = useRouter();
  const { me } = useSession();
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const core = useLeagueCore(leagueId);
  const list = useTournaments(leagueId);
  const holds = useTitleHolds(leagueId);
  const admin = me?.role === 'ADMIN';

  useHeaderSlot(
    {
      subtitle: 'Events',
      actions: admin ? <IconButton icon={Plus} label="New tournament" onPress={() => router.push('/tournaments/new')} /> : null,
    },
    [admin],
  );

  if (!leagueId || list.isPending) return <StateView loading />;
  if (list.isError) return <StateView message="Couldn't load the tournaments." action={{ label: 'Try again', onPress: () => void list.refetch() }} />;

  const nameOf = (id: number | null | undefined) => core.data?.members.find((m) => m.userId === id)?.name ?? 'A player';
  const open = list.data.find(isOpen) ?? null;
  const past = list.data.filter((t) => !isOpen(t));
  const current_ = (holds.data ?? []).filter((h) => !h.until);
  const memberIds = new Set((core.data?.members ?? []).filter((m) => m.active).map((m) => m.userId));

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} tintColor={colors.textMuted} />}>
      {open ? (
        <OpenCard
          tournament={open}
          leagueId={leagueId}
          nameOf={nameOf}
          canJoin={!!me && memberIds.has(me.id)}
          myId={me?.id ?? null}
          isAdmin={admin}
          onOpen={() => router.push(`/tournaments/${open.id}`)}
        />
      ) : (
        <EmptyState
          icon={Trophy}
          title="No tournament on"
          body={admin ? 'Announce one and the app draws the title you all play for.' : 'When one is announced, the title you play for shows up here.'}
          action={admin ? { label: 'New tournament', onPress: () => router.push('/tournaments/new') } : undefined}
        />
      )}

      {current_.length > 0 && (
        <Group title="Titles and who holds them">
          {current_.map((h, i) => (
            <Row key={`${h.titleId}`} divider={i > 0} label={`${h.title}, held by ${nameOf(h.userId)}`}>
              <View style={styles.flex}>
                <Text numberOfLines={1}>{h.title}</Text>
                <Text variant="small" muted>
                  {`Since ${month(h.since)}${h.defences > 0 ? ` · ${h.defences} ${h.defences === 1 ? 'defence' : 'defences'}` : ''}`}
                </Text>
              </View>
              <Text variant="label" color={colors.winner}>{`♛ ${nameOf(h.userId)}`}</Text>
            </Row>
          ))}
        </Group>
      )}

      {past.length > 0 && (
        <Group title="Past tournaments">
          {past.map((t, i) => (
            <Row key={t.id} divider={i > 0} onPress={() => router.push(`/tournaments/${t.id}`)} label={pastLabel(t, nameOf)}>
              <View style={styles.flex}>
                <Text numberOfLines={1} muted={t.status === 'cancelled'}>
                  {t.title}
                </Text>
                <Text variant="small" muted>
                  {t.status === 'cancelled' ? `Cancelled · ${month(t.createdAt)}` : `${t.entries.length} players · ${month(t.endedAt ?? t.createdAt)}`}
                </Text>
              </View>
              {t.status === 'finished' && <Text variant="label" color={colors.winner}>{`♛ ${nameOf(t.championUserId)}`}</Text>}
            </Row>
          ))}
        </Group>
      )}
    </ScrollView>
  );
}

function pastLabel(t: Tournament, nameOf: (id: number | null | undefined) => string): string {
  return t.status === 'finished' ? `${t.title}, won by ${nameOf(t.championUserId)}` : `${t.title}, cancelled`;
}

/** The tournament that's on: announced (join) or live. */
function OpenCard({
  tournament: t,
  leagueId,
  nameOf,
  canJoin,
  myId,
  isAdmin,
  onOpen,
}: {
  tournament: Tournament;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  canJoin: boolean;
  myId: number | null;
  isAdmin: boolean;
  onOpen: () => void;
}) {
  const act = useTournamentAction(leagueId);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const joined = myId !== null && t.entries.some((e) => e.userId === myId);
  const open = entriesOpen(t);
  const format = FORMAT_NAMES[t.format] ?? t.format;
  const status = t.status === 'live' ? `${format} · live` : `${format} · join by ${when(t.joinBy)} · ${t.entries.length} in`;
  const next = nextSeries(t, myId);
  const router = useRouter();
  const mayPlay = !!next && next.role != null && (isAdmin || (myId !== null && (next.player1Id === myId || next.player2Id === myId)));

  const toggle = async () => {
    setBusy(true);
    setError(null);
    setError(await act(t.id, joined ? 'leave' : 'join'));
    setBusy(false);
  };

  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${t.title}, ${status}. Open the tournament`} onPress={onOpen} style={({ pressed }) => [styles.cardTop, pressed && styles.pressed]}>
        <Text variant="small" muted>
          {t.status === 'live' ? 'Playing for' : 'Up for grabs'}
        </Text>
        <Text fixed style={styles.title} numberOfLines={2}>
          {t.title}
        </Text>
        <View style={styles.defender}>
          <Crown size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
          <Text variant="label" muted={!t.defenderUserId}>
            {t.defenderUserId ? `${nameOf(t.defenderUserId)} defends it` : 'A new title: nobody holds it yet'}
          </Text>
        </View>
        <Text variant="small" muted>
          {status}
        </Text>
        {t.entries.length > 0 && (
          <Text variant="small" muted numberOfLines={2}>
            {t.entries.map((e) => nameOf(e.userId)).join(', ')}
          </Text>
        )}
      </Pressable>
      {next && (
        <View style={styles.cardFoot}>
          <Text variant="label">{`Next: ${nameOf(next.player1Id)} vs ${nameOf(next.player2Id)}${next.role ? ` · ${next.role}` : ''}`}</Text>
          {mayPlay && (
            <Button
              title="Play it"
              onPress={() =>
                router.push({
                  pathname: '/face-off',
                  params: { leagueId: String(leagueId), role: next.role ?? '', left: String(next.player1Id), right: String(next.player2Id), series: String(next.id) },
                })
              }
            />
          )}
        </View>
      )}
      {canJoin && open && (
        <View style={styles.cardFoot}>
          {error && <Text color={colors.danger}>{error}</Text>}
          <Button title={joined ? 'Leave' : "I'm in"} kind={joined ? 'quiet' : 'primary'} busy={busy} onPress={toggle} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.edge, gap: space.section, paddingBottom: space.section * 2 },
  flex: { flex: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  cardTop: { padding: space.lg, gap: space.xs },
  cardFoot: { paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.sm },
  pressed: { backgroundColor: colors.surfaceRaised },
  title: { fontFamily: fonts.display, fontSize: 40, lineHeight: 42, color: colors.text, letterSpacing: 0.5 },
  defender: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.xs },
});
