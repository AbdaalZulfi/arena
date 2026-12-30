import { useRouter } from 'expo-router';
import { ChevronRight, Trophy } from 'lucide-react-native';
import { useId, useState } from 'react';
import type { ReactElement } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type RefreshControlProps } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { entriesOpen, FORMAT_NAMES, isOpen, month, nextSeries, seriesLabel, useTournamentAction, type TitleHold, type Tournament } from '@/src/core/tournaments/api';
import { HallOfFame } from '@/src/core/tournaments/HallOfFame';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import { seriesAction, useReadiness } from '@/src/core/tournaments/readiness';
import type { RoleLook } from '@/src/core/tournaments/RoundsView';
import { gameModules } from '@/src/games/registry';
import { Challenges } from '@/src/core/tournaments/Challenges';
import { NextCountdown } from '@/src/core/tournaments/NextCountdown';
import { PANEL_MIN, useLayout } from '@/src/theme/layout';
import { colors, fonts, iconStroke, radius, space } from '@/src/theme/tokens';
import { EmptyState } from '@/src/ui/EmptyState';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

interface Member {
  userId: number;
  name: string;
  active: boolean;
}

interface Props {
  leagueId: number;
  gameId: string | undefined;
  tournaments: Tournament[];
  holds: TitleHold[];
  members: Member[];
  roles: RoleLook[];
  /** The tournament that's on, or the champion's for a few days after (as on phones). */
  open: Tournament | null;
  /** While no tournament is on: "Next up: a title fight" or "…a new title". */
  nextUp: string | null;
  /** While none is on: what comes next and when Arena announces it (the countdown). */
  next: { kind: string; at: string } | null;
  champion: Tournament | null;
  myId: number | null;
  isAdmin: boolean;
  canJoin: boolean;
  nameOf: (id: number | null | undefined) => string;
  howWon: (t: Tournament) => string;
  closesIn: (iso: string | null | undefined) => string;
  /** Pull to refresh, as on phones. */
  refresh: ReactElement<RefreshControlProps>;
}

/**
 * Events on tablets and desktops (PLAN.md 8, user decision 2026-12-17: no tabs on a page when there's room).
 * Desktop: the tournament card and the past tournaments on the left, the Hall of Fame wall in a column on
 * the right (400 px, 360 under 1280). Tablet: the card, then the Hall of Fame split in two (the King's print
 * beside the titles), then the past tournaments. The past tournaments' own page stays for links.
 */
export function EventsWide(p: Props) {
  const router = useRouter();
  const { desktop, pageWidth, gutter } = useLayout();
  const { width: window } = useWindowDimensions();
  const slim = window < PANEL_MIN;
  const content = pageWidth - gutter * 2;
  const hallW = slim ? 360 : 400;
  const gap = slim ? 32 : 40;
  const past = p.tournaments.filter((t) => !isOpen(t));
  const shown = p.open ?? p.champion;

  const nextUp = !p.open && p.next ? (
    <View style={styles.countdown}><NextCountdown kind={p.next.kind} at={p.next.at} large adminOf={p.isAdmin ? p.leagueId : null} /></View>
  ) : p.nextUp && <Text variant="small" muted style={styles.nextUp}>{p.nextUp}</Text>;
  const card = shown ? (
    <View>
    <Challenges style={styles.challenges} />
    <EventCard {...p} tournament={shown} finished={!p.open} height={desktop ? 430 : 400} titleSize={!desktop ? 84 : slim ? 72 : 92}
      onOpen={() => router.push(`/tournaments/${shown.id}`)} />
    {nextUp}
    </View>
  ) : p.next ? (
    <View>
    <Challenges style={styles.challenges} />
    {nextUp}
    </View>
  ) : (
    <View>
    <Challenges style={styles.challenges} />
    <EmptyState
      icon={Trophy}
      title="No tournament on"
      body={p.isAdmin ? 'Announce one and the app draws the title you all play for.' : 'When one is announced, the title you play for shows up here.'}
      action={p.isAdmin ? { label: 'New tournament', onPress: () => router.push('/tournaments/new') } : undefined}
    />
    {nextUp}
    </View>
  );
  const list = past.length > 0 && <PastRows leagueId={p.leagueId} gameId={p.gameId} tournaments={past} nameOf={p.nameOf} />;
  const hall = (width: number, split: boolean) => (
    <HallOfFame members={p.members} holds={p.holds} tournaments={p.tournaments} myId={p.myId} width={width} split={split} />
  );

  return (
    <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingHorizontal: gutter }]} refreshControl={p.refresh}>
      {desktop ? (
        <View style={[styles.columns, { gap }]}>
          <View style={styles.main}>
            {card}
            {list}
          </View>
          <View style={{ width: hallW }}>{hall(hallW, false)}</View>
        </View>
      ) : (
        <View style={styles.stack}>
          {card}
          {hall(content, true)}
          {list}
        </View>
      )}
    </ScrollView>
  );
}

/**
 * The tournament that's on, as a poster (prototype `.lv`): its title big in Bebas, the next match's role
 * cut on the diagonal with both players' heroes printed in ink behind (you on the left), VS, and the one
 * action for the viewer. Before it starts: who's in and Join / Leave. For a few days after: the champion in amber.
 */
function EventCard({ tournament: t, finished, height: H, titleSize, leagueId, gameId, roles, myId, isAdmin, canJoin, nameOf, howWon, closesIn, onOpen }: Props & {
  tournament: Tournament;
  finished: boolean;
  height: number;
  titleSize: number;
  onOpen: () => void;
}) {
  const module = gameId ? gameModules[gameId] : undefined;
  const Ink = module?.PlayerInk;
  const act = useTournamentAction(leagueId);
  const openMatch = useOpenMatch(module?.MatchReveal);
  const [w, setW] = useState<number>(0);
  // Unique per card: the web resolves gradient ids page-wide.
  const fadeId = `underTitle${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const live = t.status === 'live';
  const format = FORMAT_NAMES[t.format] ?? t.format;
  const next = live ? nextSeries(t, myId) : null;
  const { ready, step } = useReadiness(gameId, leagueId, live ? t.id : null);
  const action = next ? seriesAction(t, next, myId, isAdmin, !!step, ready) : null;
  const joined = myId !== null && t.entries.some((e) => e.userId === myId);

  // Who's printed: the next match's two players (you on the left), the champion, or the first two in.
  const mine = !!next && myId !== null && (next.player1Id === myId || next.player2Id === myId);
  const entrants = [...t.entries.map((e) => e.userId)].sort((a, b) => Number(b === t.defenderUserId) - Number(a === t.defenderUserId));
  const [left, right]: [number | null, number | null] = finished
    ? [t.championUserId ?? null, null]
    : next
      ? next.player2Id === myId ? [next.player2Id ?? null, next.player1Id ?? null] : [next.player1Id ?? null, next.player2Id ?? null]
      : [entrants[0] ?? null, entrants[1] ?? null];
  const look = roles.find((r) => r.name.toLowerCase() === (next?.role ?? '').toLowerCase());
  const fill = finished ? colors.winner : next?.role ? roleFill(next.role, look?.color) : colors.textMuted;
  const tint = finished ? 0.22 : next?.role ? 0.5 : 0.12;
  const ink = finished ? colors.winnerEdge : colors.text;
  const printH = H - 74;
  const half = w / 2;

  const line = finished
    ? `♛ ${nameOf(t.championUserId)}. ${howWon(t)}`
    : next
      ? `${seriesLabel(t, next)}, ${mine ? 'you' : nameOf(left)} against ${nameOf(right)}`
      : [format, live ? 'live' : closesIn(t.startsAt ?? t.joinBy), t.entries.length === 0 ? 'nobody in yet' : `${t.entries.length} in`,
          t.defenderUserId ? `${nameOf(t.defenderUserId)} defends it` : null].filter(Boolean).join(' · ');

  const toggle = async () => {
    setBusy(true);
    setError(null);
    setError(await act(t.id, joined ? 'leave' : 'join'));
    setBusy(false);
  };
  const play = () =>
    next &&
    openMatch({ leagueId, role: next.role ?? '', left: next.player1Id!, right: next.player2Id!, series: next.id }, !!ready?.[next.id]?.[0] && !!ready?.[next.id]?.[1]);

  // The one thing to do here (as on the phone's card): get ready, play, or join; the admin's new one after a win.
  const button = finished
    ? null
    : action === 'ready' ? <Big label={step?.call ?? step?.verb ?? 'Play'} onPress={onOpen} />
      : action === 'play' ? <Big label="Play" onPress={play} />
        : action === 'open' ? <Big label="Open" onPress={onOpen} quiet />
          : action === 'wait' ? <Text muted>Waiting</Text>
            : canJoin && entriesOpen(t) && myId !== null && myId === t.defenderUserId ? <Text muted>You're defending</Text>
              : canJoin && entriesOpen(t) ? <Big label={joined ? 'Leave' : 'Join'} onPress={() => void toggle()} quiet={joined} busy={busy} />
                : null;

  return (
    <View style={[styles.card, { height: H }, finished && styles.cardWon]} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${t.title}. ${line}. Open the tournament`} onPress={onOpen}
        style={({ pressed }) => [StyleSheet.absoluteFill, pressed && styles.pressed]}>
        {w > 0 && (
          <>
            {/* The role's colour cut on the diagonal (the match screen's). */}
            <Svg style={StyleSheet.absoluteFill} width={w} height={H} pointerEvents="none">
              <Polygon points={`0,0 ${w * 0.62},0 ${w * 0.38},${H} 0,${H}`} fill={fill} fillOpacity={tint} />
            </Svg>
            {Ink && left != null && (
              <Ink leagueId={leagueId} userId={left} width={finished ? w * 0.6 : half} height={printH} ink={ink} style={styles.inkLeft} />
            )}
            {Ink && right != null && <Ink leagueId={leagueId} userId={right} width={half} height={printH} ink={ink} style={styles.inkRight} />}
            {/* The prints melt into the card under the title. */}
            <Svg style={[StyleSheet.absoluteFill, { top: H * 0.4 }]} width={w} height={H * 0.6} pointerEvents="none">
              <Defs>
                <LinearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.surface} stopOpacity={0} />
                  <Stop offset="0.72" stopColor={colors.surface} stopOpacity={1} />
                </LinearGradient>
              </Defs>
              <Rect width={w} height={H * 0.6} fill={`url(#${fadeId})`} />
            </Svg>
            {next && <Text fixed style={[styles.vs, { left: w / 2 - 80, top: H * 0.32 - 60 }]}>VS</Text>}
          </>
        )}
      </Pressable>
      <View style={styles.inner} pointerEvents="box-none">
        <Text fixed accessibilityRole="header" style={[styles.title, { fontSize: titleSize, lineHeight: titleSize * 0.87 }]} numberOfLines={2} pointerEvents="none">
          {t.title}
        </Text>
        <View style={styles.row} pointerEvents="box-none">
          <Text style={styles.line} color={finished ? colors.winner : colors.text} numberOfLines={2} pointerEvents="none">
            {line}
          </Text>
          {button}
        </View>
        {error && <Text variant="small" color={colors.danger}>{error}</Text>}
      </View>
    </View>
  );
}

/** The card's one action, big (prototype `.btn`): white, or quiet with a border. */
function Big({ label, onPress, quiet, busy }: { label: string; onPress: () => void; quiet?: boolean; busy?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: !!busy }} disabled={busy} onPress={onPress}
      style={({ pressed }) => [styles.big, quiet ? styles.bigQuiet : styles.bigPrimary, (pressed || busy) && styles.bigPressed]}>
      <Text style={styles.bigLabel} color={quiet ? colors.text : colors.onAccent}>{label}</Text>
    </Pressable>
  );
}

/**
 * Past tournaments as lines (prototype `past()`): the champion's face, the title, the format and month,
 * the champion in amber. On the Events page on wide screens, and on the past tournaments page there.
 */
export function PastRows({ leagueId, gameId, tournaments, nameOf, heading = true }: {
  leagueId: number;
  gameId: string | undefined;
  tournaments: Tournament[];
  nameOf: (id: number | null | undefined) => string;
  heading?: boolean;
}) {
  const router = useRouter();
  const Avatar = gameId ? gameModules[gameId]?.ProfileAvatar : undefined;
  return (
    <View>
      {heading && <Text variant="subheading" accessibilityRole="header" style={styles.pastHead}>Past tournaments</Text>}
      {tournaments.map((t) => {
        const won = t.status === 'finished' && t.championUserId != null;
        return (
          <Pressable key={t.id} accessibilityRole="button" onPress={() => router.push(`/tournaments/${t.id}`)}
            accessibilityLabel={won ? `${t.title}, won by ${nameOf(t.championUserId)}` : `${t.title}, cancelled`}
            style={({ pressed }) => [styles.past, pressed && styles.pastPressed]}>
            {won && Avatar ? <Avatar leagueId={leagueId} userId={t.championUserId!} name={nameOf(t.championUserId)} size={40} /> : <View style={styles.noFace} />}
            <View style={styles.flex}>
              <Text style={styles.bold} muted={!won} numberOfLines={1}>{t.title}</Text>
              <Text variant="small" muted numberOfLines={1}>
                {won ? `${FORMAT_NAMES[t.format] ?? t.format}, ${month(t.endedAt ?? t.createdAt)}` : `Cancelled, ${month(t.createdAt)}`}
              </Text>
            </View>
            {won && <Text style={styles.bold} color={colors.winner} numberOfLines={1}>{nameOf(t.championUserId)}</Text>}
            <ChevronRight size={18} strokeWidth={iconStroke} color={colors.textMuted} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  challenges: { marginBottom: space.lg },
  nextUp: { textAlign: 'center', marginTop: space.md },
  countdown: { marginTop: space.lg },
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingTop: space.md, paddingBottom: 48 },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  main: { flex: 1, minWidth: 0, gap: 36 },
  stack: { gap: 36 },
  card: { borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  cardWon: { borderColor: colors.winnerEdge },
  pressed: { opacity: 0.85 },
  inkLeft: { position: 'absolute', left: 0, top: 0 },
  inkRight: { position: 'absolute', right: 0, top: 0 },
  // 20 of room all round for the glow to fade out inside the box (Android cuts a shadow off at the box).
  vs: { position: 'absolute', width: 160, padding: 20, textAlign: 'center', fontFamily: fonts.display, fontSize: 74, lineHeight: 80, color: colors.text, transform: [{ skewX: '-10deg' }], textShadowColor: colors.bg, textShadowRadius: 20, textShadowOffset: { width: 0, height: 2 } },
  inner: { position: 'absolute', left: 28, right: 28, bottom: 26, gap: space.md },
  title: { fontFamily: fonts.display, color: colors.text, letterSpacing: 0.5, paddingTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  line: { flex: 1 },
  big: { height: 52, minWidth: 140, paddingHorizontal: 40, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  bigPrimary: { backgroundColor: colors.accent },
  bigQuiet: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  bigPressed: { opacity: 0.8 },
  bigLabel: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20 },
  pastHead: { paddingBottom: space.md },
  past: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 60, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  pastPressed: { opacity: 0.7 },
  noFace: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border },
  bold: { fontFamily: fonts.bold },
  flex: { flex: 1 },
});
