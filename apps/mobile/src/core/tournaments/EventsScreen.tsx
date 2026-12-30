import { useRouter } from 'expo-router';
import { Crown, History, Layers, Plus, Trophy } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useCards } from '@/src/core/cards/api';
import { KIND_COLOURS } from '@/src/core/cards/PowerCard';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { useHeaderSlot } from '@/src/core/shell/HeaderSlot';
import {
  entriesOpen,
  FORMAT_NAMES,
  isOpen,
  nextSeries,
  nextUpLine,
  useNextTournament,
  useTitleHolds,
  useTournamentAction,
  useTournaments,
  type Tournament,
} from '@/src/core/tournaments/api';
import { useLeagueRefresh } from '@/src/core/league/useLeagueRefresh';
import { EventsWide } from '@/src/core/tournaments/EventsWide';
import { HallOfFame } from '@/src/core/tournaments/HallOfFame';
import { LivesRoll } from '@/src/core/tournaments/LivesRoll';
import { NextCountdown } from '@/src/core/tournaments/NextCountdown';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import { gameModules } from '@/src/games/registry';
import { Challenges } from '@/src/core/tournaments/Challenges';
import { seriesAction, useReadiness } from '@/src/core/tournaments/readiness';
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
      <>
      {/* Lucky Lives: your lives, rolled for you once when it starts. Wide screens roll too. */}
      <LivesRoll tournament={open} myId={me?.id ?? null} />
      <EventsWide leagueId={leagueId} gameId={current?.gameId} tournaments={list.data} holds={holds.data ?? []} members={core.data?.members ?? []}
        roles={core.data?.game.definition.defaultRoles ?? []} open={open} champion={champion} nextUp={nextUp} next={!open && next.data?.at ? { kind: next.data.kind, at: next.data.at } : null} myId={me?.id ?? null} isAdmin={admin}
        canJoin={!!me && memberIds.has(me.id)} nameOf={nameOf} howWon={(t) => howWon(t, nameOf)} closesIn={closesIn} refresh={refresh} />
      </>
    );
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={refresh}>
      {/* Lucky Lives: your lives, rolled for you once when it starts. */}
      <LivesRoll tournament={open} myId={me?.id ?? null} />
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
        <OpenCard
          tournament={open}
          leagueId={leagueId}
          nameOf={nameOf}
          canJoin={!!me && memberIds.has(me.id)}
          myId={me?.id ?? null}
          isAdmin={admin}
          gameId={current?.gameId}
          onOpen={() => router.push(`/tournaments/${open.id}`)}
          onRounds={() => router.push(`/tournaments/${open.id}`)}
        />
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
  // Lucky Lives has no table: the last one in, or the most lives left when nobody ran out.
  if (!final && t.format === 'lucky_lives') {
    const others = t.entries.filter((e) => e.userId !== champ);
    const mine = t.entries.find((e) => e.userId === champ)?.livesLeft;
    return others.every((e) => e.livesLeft === 0) ? `${verb}. The last one in${mine ? `, ${mine} ${mine === 1 ? 'life' : 'lives'} left` : ''}.` : `${verb}. Most lives left${mine ? `: ${mine}` : ''}.`;
  }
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

/**
 * When it starts: "open to join" while the admin hasn't started it (user decision 2026-12-17: no entry
 * deadline); an older tournament with a join-by time: "starts in 1d 4h", "starts in 20m", "starting".
 */
function closesIn(iso: string | null | undefined): string {
  if (!iso) return 'open to join';
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'starting';
  // The last hour counts down by the second (it starts by itself).
  // Said with its units (owner 2026-12-18 read "51:23" as hours).
  if (ms < 3_600_000) return `starts in ${Math.floor(ms / 60000)}m ${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}s`;
  const m = Math.floor(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d > 0) return `starts in ${d}d${h ? ` ${h}h` : ''}`;
  if (h > 0) return `starts in ${h}h`;
  return `starts in ${Math.max(1, m)}m`;
}

/**
 * The tournament that's on (user decision 2026-12-14: concise). One top line (format and countdown or
 * live), the title over a faded trophy, the defender only when there is one, and one row: the faces of
 * who's in and the one action (Join, Leave, or Play).
 */
function OpenCard({
  tournament: t,
  leagueId,
  gameId,
  nameOf,
  canJoin,
  myId,
  isAdmin,
  onOpen,
  onRounds,
}: {
  tournament: Tournament;
  leagueId: number;
  gameId: string | undefined;
  nameOf: (id: number | null | undefined) => string;
  canJoin: boolean;
  myId: number | null;
  isAdmin: boolean;
  onOpen: () => void;
  /** The tournament on its Rounds tab, where heroes are picked. */
  onRounds: () => void;
}) {
  const act = useTournamentAction(leagueId);
  // One that starts by itself: its clock ticks.
  const [, setTick] = useState<number>(0);
  const ticking = t.status === 'announced' && !!t.startsAt;
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [ticking]);
  // Its power-up: the title's card (a Challenge has none).
  const deck = useCards(leagueId);
  const powerUp = t.format === 'challenge' ? null : (deck.data?.find((c) => c.titleId === t.titleId) ?? null);
  const openMatch = useOpenMatch(gameId ? gameModules[gameId]?.MatchReveal : undefined);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const joined = myId !== null && t.entries.some((e) => e.userId === myId);
  const open = entriesOpen(t);
  const live = t.status === 'live';
  const format = FORMAT_NAMES[t.format] ?? t.format;
  const next = live ? nextSeries(t, myId) : null;
  const { ready, step } = useReadiness(gameId, leagueId, live ? t.id : null);
  const action = next ? seriesAction(t, next, myId, isAdmin, !!step, ready) : null;
  const pill = action === 'ready' ? step?.verb ?? 'Play' : action === 'play' ? 'Play' : action === 'open' ? 'Open' : null;
  const Avatar = gameId ? gameModules[gameId]?.ProfileAvatar : undefined;
  const faces = t.entries.slice(0, 4);

  const toggle = async () => {
    setBusy(true);
    setError(null);
    setError(await act(t.id, joined ? 'leave' : 'join'));
    setBusy(false);
  };
  const play = () =>
    next &&
    openMatch({ leagueId, role: next.role ?? '', left: next.player1Id!, right: next.player2Id!, series: next.id }, !!ready?.[next.id]?.[0] && !!ready?.[next.id]?.[1]);

  return (
    <View style={styles.card}>
      <View style={styles.watermark} pointerEvents="none">
        <Trophy size={150} strokeWidth={1} color={colors.border} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${t.title}, ${format}, ${live ? 'live' : closesIn(t.startsAt ?? t.joinBy)}, ${t.entries.length} in. Open the tournament`}
        onPress={onOpen} style={({ pressed }) => [styles.open, pressed && styles.openPressed]}>
      <View style={styles.topLine}>
        {live && <View style={styles.liveDot} />}
        <Text variant="small" muted numberOfLines={1}>
          {live ? `${format} · live` : `${format} · ${closesIn(t.startsAt ?? t.joinBy)}`}
        </Text>
      </View>
      <Text fixed style={styles.title} numberOfLines={3}>
        {t.title}
      </Text>
      {t.defenderUserId && (
        <View style={styles.defender}>
          <Crown size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
          <Text variant="small" muted>{`${nameOf(t.defenderUserId)} defends it`}</Text>
        </View>
      )}
      {powerUp && (
        <View style={styles.defender}>
          <Layers size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
          <Text variant="small" muted>{`Power-up: ${powerUp.name}`}</Text>
        </View>
      )}
      </Pressable>
      <View style={styles.bottom}>
        <Pressable accessibilityRole="button" accessibilityLabel="Open the tournament" onPress={onOpen} style={styles.faces}>
          {faces.map((e, i) => (
            <View key={e.userId} style={[styles.faceWrap, i > 0 && styles.faceOverlap]}>
              {Avatar ? <Avatar leagueId={leagueId} userId={e.userId} name={nameOf(e.userId)} size={30} /> : <View style={styles.faceStub} />}
            </View>
          ))}
          <Text variant="small" muted style={styles.count}>
            {t.entries.length === 0 ? 'Nobody in yet' : `${t.entries.length} in`}
          </Text>
        </Pressable>
        {pill ? (
          <Pill label={pill} onPress={action === 'play' ? play : onRounds} primary={action !== 'open'} />
        ) : action === 'wait' ? (
          <Text variant="small" muted>Waiting</Text>
        ) : canJoin && open && myId !== null && myId === t.defenderUserId ? (
          <Text variant="small" muted>You're defending</Text>
        ) : canJoin && open ? (
          <Pill label={joined ? 'Leave' : 'Join'} onPress={toggle} primary={!joined} busy={busy} />
        ) : null}
      </View>
      {error && <Text variant="small" color={colors.danger}>{error}</Text>}
    </View>
  );
}

function Pill({ label, onPress, primary, busy }: { label: string; onPress: () => void; primary?: boolean; busy?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: !!busy }} disabled={busy} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [styles.pill, primary ? styles.pillPrimary : styles.pillQuiet, (pressed || busy) && styles.pillPressed]}>
      <Text variant="label" color={primary ? colors.onAccent : colors.text}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  challenges: { marginBottom: space.lg },
  nextUp: { textAlign: 'center', marginTop: space.md },
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.edge, gap: space.section, paddingBottom: space.section * 2 },
  flex: { flex: 1 },
  tabs: { flexDirection: 'row', gap: space.xs, padding: space.xs, borderRadius: radius.surface, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: radius.control },
  tabOn: { backgroundColor: colors.surfaceRaised },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', padding: space.lg, gap: space.sm },
  pressed: { backgroundColor: colors.surfaceRaised },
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
  center: { textAlign: 'center' },
  openPressed: { opacity: 0.7 },
  topLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger },
  title: { fontFamily: fonts.display, fontSize: 40, lineHeight: 40, color: colors.text, letterSpacing: 0.5, paddingRight: space.md },
  defender: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.xs },
  faces: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  faceWrap: { borderRadius: radius.full, borderWidth: 2, borderColor: colors.surface },
  faceOverlap: { marginLeft: -10 },
  faceStub: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.surfaceRaised },
  count: { marginLeft: space.sm },
  pill: { minWidth: 96, height: 40, paddingHorizontal: space.lg, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  pillPrimary: { backgroundColor: colors.accent },
  pillQuiet: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  pillPressed: { opacity: 0.8 },
});
