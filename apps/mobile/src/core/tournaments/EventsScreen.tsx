import { useRouter } from 'expo-router';
import { Crown, History, Plus, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useCards } from '@/src/core/cards/api';
import { KIND_COLOURS } from '@/src/core/cards/PowerCard';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { useHeaderSlot } from '@/src/core/shell/HeaderSlot';
import { HILL_WINS, isOpen, nextUpLine, useNextTournament, useTitleHolds, useTournaments, type Tournament } from '@/src/core/tournaments/api';
import { useLeagueRefresh } from '@/src/core/league/useLeagueRefresh';
import { EventsWide } from '@/src/core/tournaments/EventsWide';
import { HallOfFame } from '@/src/core/tournaments/HallOfFame';
import { NextCountdown } from '@/src/core/tournaments/NextCountdown';
import { OpenTournament } from '@/src/core/tournaments/TournamentCard';
import { gameModules } from '@/src/games/registry';
import { Challenges } from '@/src/core/tournaments/Challenges';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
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
  const countdown = !open && next.data?.at ? <NextCountdown kind={next.data.kind} at={next.data.at} adminOf={admin ? leagueId : null} /> : null;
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
        open={open} champion={champion} nextUp={nextUp} next={!open && next.data?.at ? { kind: next.data.kind, at: next.data.at } : null} myId={me?.id ?? null} isAdmin={admin}
        canJoin={!!me && memberIds.has(me.id)} nameOf={nameOf} howWon={(t) => howWon(t, nameOf)} refresh={refresh} />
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
          <ChampionCard tournament={champion} leagueId={leagueId} gameId={current?.gameId} nameOf={nameOf}
            onOpen={() => router.push(`/tournaments/${champion.id}`)} />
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

/** After the champion's name, how they won: " beat Rauf 2–1 in the final.", " defended it.", " is the first to hold it." */
function wonLine(t: Tournament, nameOf: (id: number | null | undefined) => string): string {
  const champ = t.championUserId;
  const final = [...t.series].reverse().find((s) => (s.stage === 'climb' || s.stage === 'decider') && s.winnerId === champ);
  if (final) {
    const loser = final.player1Id === champ ? final.player2Id : final.player1Id;
    return ` beat ${nameOf(loser)} ${Math.max(final.wins1, final.wins2)}–${Math.min(final.wins1, final.wins2)} in the final.`;
  }
  return t.defenderUserId === champ ? ' defended it.' : t.defenderUserId ? ` took it from ${nameOf(t.defenderUserId)}.` : ' is the first to hold it.';
}

/** One line on how the champion won: the final's score, or the table. */
function howWon(t: Tournament, nameOf: (id: number | null | undefined) => string): string {
  const champ = t.championUserId;
  const final = [...t.series].reverse().find((s) => (s.stage === 'climb' || s.stage === 'decider') && s.winnerId === champ);
  const verb = t.defenderUserId === champ ? 'Defended it' : t.defenderUserId ? `Took it from ${nameOf(t.defenderUserId)}` : 'First to hold it';
  // Lucky Lives has no table: it goes to the last one in.
  if (!final && t.format === 'lucky_lives') {
    const mine = t.entries.find((e) => e.userId === champ)?.livesLeft;
    return `${verb}. The last one in${mine ? `, ${mine} ${mine === 1 ? 'life' : 'lives'} left` : ''}.`;
  }
  if (!final && t.format === 'king_of_the_hill') return `${verb}. ${HILL_WINS} wins as king.`;
  if (!final) return `${verb}. Topped the table.`;
  const loser = final.player1Id === champ ? final.player2Id : final.player1Id;
  // With a final, its score says it all (owner 2026-12-18).
  return `Beat ${nameOf(loser)} ${Math.max(final.wins1, final.wins2)}–${Math.min(final.wins1, final.wins2)} in the final.`;
}

/** The latest champion, for a few days after the tournament ends: amber, theirs to enjoy. */
/**
 * The latest champion, for a few days after the tournament ends (owner 2026-12-18: no button, a better
 * design): a poster in amber, their framed face, their name and the title. Tap it for the tournament.
 */
function ChampionCard({
  tournament: t,
  leagueId,
  gameId,
  nameOf,
  onOpen,
}: {
  tournament: Tournament;
  leagueId: number;
  gameId: string | undefined;
  nameOf: (id: number | null | undefined) => string;
  onOpen: () => void;
}) {
  const Avatar = gameId ? gameModules[gameId]?.ProfileAvatar : undefined;
  const name = nameOf(t.championUserId);
  // The card takes the colour of the title that was won: its power-up's kind (owner 2026-12-18: gold is
  // the season champion's alone). A title without a power-up: plain.
  const deck = useCards(leagueId);
  const kind = deck.data?.find((x) => x.titleId === t.titleId)?.kind;
  const hue = kind ? KIND_COLOURS[kind] : undefined;
  const edge = hue?.mid ?? colors.border;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name} is the champion of ${t.title}. ${howWon(t, nameOf)} Open the tournament`} onPress={onOpen}
      style={({ pressed }) => [styles.champCard, { borderColor: edge, backgroundColor: hue ? `${hue.mid}24` : colors.surface }, pressed && styles.openPressed]}>
      <View style={styles.watermark} pointerEvents="none">
        <Crown size={200} strokeWidth={0.8} color={hue ? `${hue.mid}33` : colors.border} />
      </View>
      {/* A small face on the left; the title, and under it one sentence that starts with their name (owner 2026-12-18). */}
      <View style={styles.champRow}>
        {Avatar ? <Avatar leagueId={leagueId} userId={t.championUserId!} name={name} size={72} /> : <View style={styles.faceStub} />}
        <View style={styles.champWhat}>
          <Text fixed style={styles.champTitle} numberOfLines={2} adjustsFontSizeToFit>
            {t.title}
          </Text>
          <Text variant="small" muted numberOfLines={2}>
            <Text variant="small" style={styles.champName} color={hue?.ink ?? colors.text}>{name}</Text>
            {wonLine(t, nameOf)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  challenges: { marginBottom: space.lg },
  nextUp: { textAlign: 'center', marginTop: space.md },
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.edge, gap: space.section, paddingBottom: space.section * 2 },
  tabs: { flexDirection: 'row', gap: space.xs, padding: space.xs, borderRadius: radius.surface, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: radius.control },
  tabOn: { backgroundColor: colors.surfaceRaised },
  watermark: { position: 'absolute', right: -28, top: -12, opacity: 0.6, transform: [{ rotate: '12deg' }] },
  open: { gap: space.sm },
  stack: { gap: space.lg },
  champCard: {
    borderRadius: radius.surface,
    borderWidth: 1,
    overflow: 'hidden',
    padding: space.lg,
    gap: space.md,
  },
  champRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  champWhat: { flex: 1, gap: space.xs },
  champTitle: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.text, letterSpacing: 0.5 },
  champName: { fontFamily: fonts.bold },
  openPressed: { opacity: 0.7 },
  faceStub: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.surfaceRaised },
});
