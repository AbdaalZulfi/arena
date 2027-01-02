import { useRouter } from 'expo-router';
import { ChevronRight, Trophy } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type RefreshControlProps } from 'react-native';

import { FORMAT_NAMES, isOpen, month, type NextTournament, type TitleHold, type Tournament } from '@/src/core/tournaments/api';
import { HallOfFame } from '@/src/core/tournaments/HallOfFame';
import { OpenTournament, WonTournament } from '@/src/core/tournaments/TournamentCard';
import { gameModules } from '@/src/games/registry';
import { Challenges } from '@/src/core/tournaments/Challenges';
import { NextCountdown } from '@/src/core/tournaments/NextCountdown';
import { PANEL_MIN, useLayout } from '@/src/theme/layout';
import { colors, fonts, iconStroke, space } from '@/src/theme/tokens';
import { EmptyState } from '@/src/ui/EmptyState';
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
  /** The tournament that's on, or the champion's for a few days after (as on phones). */
  open: Tournament | null;
  /** While no tournament is on: "Next up: a title fight" or "…a new title". */
  nextUp: string | null;
  /** While none is on: what comes next and when Arena announces it (the countdown). */
  next: NextTournament | null;
  champion: Tournament | null;
  myId: number | null;
  isAdmin: boolean;
  canJoin: boolean;
  nameOf: (id: number | null | undefined) => string;
  /** Pull to refresh, as on phones. */
  refresh: ReactElement<RefreshControlProps>;
}

/**
 * Events on tablets and desktops (PLAN.md 8, user decision 2026-12-17: no tabs on a page when there's room).
 * Desktop: the tournament card and the past tournaments on the left, the Hall of Fame wall in a column on
 * the right (400 px, 360 under 1280). Tablet: the card, then the Hall of Fame split in two (the King's print
 * beside the titles), then the past tournaments. Their heading opens the past tournaments' own page.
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
    <View style={styles.countdown}><NextCountdown next={p.next} leagueId={p.leagueId} gameId={p.gameId} nameOf={p.nameOf} myId={p.myId} isAdmin={p.isAdmin} /></View>
  ) : p.nextUp && <Text variant="small" muted style={styles.nextUp}>{p.nextUp}</Text>;
  const card = shown ? (
    <View>
    <Challenges style={styles.challenges} />
    {p.open ? (
      <OpenTournament tournament={p.open} leagueId={p.leagueId} gameId={p.gameId} nameOf={p.nameOf} canJoin={p.canJoin} myId={p.myId} isAdmin={p.isAdmin} />
    ) : (
      <WonTournament tournament={shown} leagueId={p.leagueId} gameId={p.gameId} nameOf={p.nameOf} />
    )}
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
    <HallOfFame members={p.members} holds={p.holds} tournaments={p.tournaments} width={width} split={split} />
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
 * Past tournaments as lines (prototype `past()`): the champion's face, the title, the format and month,
 * the champion in amber. On the Events page on wide screens; the heading opens them all, as posters.
 */
export function PastRows({ leagueId, gameId, tournaments, nameOf }: {
  leagueId: number;
  gameId: string | undefined;
  tournaments: Tournament[];
  nameOf: (id: number | null | undefined) => string;
}) {
  const router = useRouter();
  const Avatar = gameId ? gameModules[gameId]?.ProfileAvatar : undefined;
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel="All past tournaments" onPress={() => router.push('/tournaments/past')}
        style={({ pressed }) => [styles.pastHead, pressed && styles.pastPressed]}>
        <Text variant="subheading">Past tournaments</Text>
        <ChevronRight size={18} strokeWidth={iconStroke} color={colors.textMuted} />
      </Pressable>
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
  pastHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingBottom: space.md },
  past: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 60, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  pastPressed: { opacity: 0.7 },
  noFace: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border },
  bold: { fontFamily: fonts.bold },
  flex: { flex: 1 },
});
