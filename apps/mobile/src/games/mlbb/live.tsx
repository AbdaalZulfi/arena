import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ChevronRight, Eye } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import { useMatchesOn, useTournaments, type LiveSeries } from '@/src/core/tournaments/api';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { RoleSlice } from '@/src/games/mlbb/screens/MatchPoster';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { PulseDot } from '@/src/ui/PulseDot';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

export type LiveMatch = MlbbBootstrap['live'][number];
export type StartMatch = Omit<LiveMatch, 'startedById' | 'startedAt'>;

/** As on the server: a match nobody saved or left isn't "now" after an hour. */
const MAX_AGE_MIN = 60;

const minutes = (m: LiveMatch, now: number) => Math.max(0, Math.floor((now - new Date(m.startedAt).getTime()) / 60_000));

/** Matches being played right now, with how long for; it ticks, so a forgotten one goes away by itself. */
export function useLiveMatches(boot: MlbbBootstrap | undefined): { match: LiveMatch; minutes: number }[] {
  const live = boot?.live ?? []; // a league cached by an older version has none
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (live.length === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(timer);
  }, [boot?.live, live.length]);
  return live.map((match) => ({ match, minutes: minutes(match, now) })).filter((l) => l.minutes < MAX_AGE_MIN);
}

/** The tournament series being played right now. */
export function useLiveSeries(leagueId: number): number[] {
  const boot = useMlbbBootstrap(leagueId).data;
  return useLiveMatches(boot).flatMap((l) => (l.match.seriesId != null ? [l.match.seriesId] : []));
}

function setLive(queryClient: QueryClient, leagueId: number, update: (live: LiveMatch[]) => LiveMatch[]) {
  queryClient.setQueryData<MlbbBootstrap>(['mlbb', 'bootstrap', leagueId], (old) => (old ? { ...old, live: update(old.live ?? []) } : old));
}

/**
 * Tells everyone this phone's match is on (Start on Face-off) and, when it's left without saving, that
 * it's over; saving ends it on the server. Best effort: offline, the match is played and saved as usual.
 */
export function useAnnounceMatch(leagueId: number, resumed: boolean) {
  const { session, me } = useSession();
  const queryClient = useQueryClient();
  const up = useRef<boolean>(resumed);
  const last = useRef<Promise<unknown>>(Promise.resolve());
  const myId = me?.id ?? null;

  const start = useCallback(
    (body: StartMatch) => {
      up.current = true;
      last.current = last.current
        .then(() => session.client.PUT('/v1/mlbb/leagues/{leagueId}/matches/live', { params: { path: { leagueId } }, body }))
        .then(({ data }) => {
          if (data && up.current) setLive(queryClient, leagueId, (live) => [...live.filter((m) => m.startedById !== data.startedById), data]);
        })
        .catch(() => undefined);
    },
    [session, leagueId, queryClient],
  );
  const saved = useCallback(() => {
    up.current = false;
    setLive(queryClient, leagueId, (live) => live.filter((m) => m.startedById !== myId));
  }, [queryClient, leagueId, myId]);

  // Any way off the screen (back button, swipe): the match isn't being played here any more.
  const leave = useRef<() => void>(() => undefined);
  leave.current = () => {
    if (!up.current) return;
    up.current = false;
    setLive(queryClient, leagueId, (live) => live.filter((m) => m.startedById !== myId));
    void last.current
      .then(() => session.client.DELETE('/v1/mlbb/leagues/{leagueId}/matches/live', { params: { path: { leagueId } } }))
      .catch(() => undefined);
  };
  useEffect(() => () => leave.current(), []);
  return { start, saved };
}

/**
 * Playing now, on everyone's Play tab (user request 2026-12-16): who's on, with which heroes, and for
 * how long. Whoever started it can tap back into the match; a tournament match opens for everyone, to
 * watch (owner 2026-12-19), and shows here from the moment a player is at it, before its heroes are in.
 */
export function PlayingNow({ leagueId, boot }: { leagueId: number; boot: MlbbBootstrap }) {
  const live = useLiveMatches(boot).slice(0, 2);
  const at = useMatchesOn(leagueId).data ?? [];
  // A tournament match with a player at it whose game hasn't started: they're picking.
  const picking = at.filter((m) => !live.some((l) => l.match.seriesId === m.seriesId)).slice(0, 2 - live.length);
  if (live.length === 0 && picking.length === 0) return null;
  return (
    <View style={styles.list}>
      {live.map((l) => (
        <LiveCard key={`${l.match.player1Id}-${l.match.player2Id}`} leagueId={leagueId} boot={boot} match={l.match} minutes={l.minutes} />
      ))}
      {picking.map((m) => <PickingCard key={m.seriesId} leagueId={leagueId} boot={boot} on={m} />)}
    </View>
  );
}

/** A tournament match its players are at, before the game starts: who's there, and a tap to watch (or, if it's yours, to play). */
function PickingCard({ leagueId, boot, on }: { leagueId: number; boot: MlbbBootstrap; on: LiveSeries }) {
  const { me } = useSession();
  const openMatch = useOpenMatch(undefined);
  const tournament = useTournaments(leagueId).data?.find((t) => t.id === on.tournamentId);
  const s = tournament?.series.find((x) => x.id === on.seriesId);
  const [box, setBox] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  if (!tournament || !s || s.winnerId != null || s.player1Id == null || s.player2Id == null) return null;
  const fill = roleFill(s.role ?? '', boot.roles.find((r) => r.name === s.role)?.color);
  const mine = me?.id === s.player1Id || me?.id === s.player2Id;
  const nameOf = (id: number) => boot.core.members.find((x) => x.userId === id)?.name ?? '?';
  const said = (id: number) => (on.here.includes(id) ? 'Here' : 'Not here');
  const side = (id: number, right?: boolean) => (
    <View style={[styles.flex, right && styles.end]}>
      <Text fixed style={styles.name} numberOfLines={1}>{nameOf(id)}</Text>
      <Text variant="small" muted numberOfLines={1}>{said(id)}</Text>
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Picking now, ${tournament.title}: ${nameOf(s.player1Id)}, ${said(s.player1Id).toLowerCase()}, vs ${nameOf(s.player2Id)}, ${said(s.player2Id).toLowerCase()}. ${mine ? 'Open your match' : 'Watch it'}`}
      onPress={() => openMatch({ leagueId, role: s.role ?? '', left: s.player1Id!, right: s.player2Id!, series: s.id }, false)}
      onLayout={(e) => setBox(e.nativeEvent.layout)}
      style={({ pressed }) => [styles.card, { borderColor: fill }, pressed && styles.pressed]}>
      <RoleSlice fill={fill} width={box.width} height={box.height} opacity={0.32} />
      <View style={styles.head}>
        <PulseDot />
        <Text variant="small" style={styles.now}>Picking now</Text>
        <Text variant="small" muted numberOfLines={1} style={styles.flex}>{`· ${tournament.title}`}</Text>
        {mine ? <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} /> : <Eye size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />}
      </View>
      <View style={styles.duel}>
        {side(s.player1Id)}
        <Text fixed style={styles.vs}>VS</Text>
        {side(s.player2Id, true)}
      </View>
    </Pressable>
  );
}

function LiveCard({ leagueId, boot, match: m, minutes: mins }: { leagueId: number; boot: MlbbBootstrap; match: LiveMatch; minutes: number }) {
  const { me } = useSession();
  const openMatch = useOpenMatch(undefined);
  const tournaments = useTournaments(m.seriesId != null ? leagueId : null);
  const title = tournaments.data?.find((t) => t.series.some((s) => s.id === m.seriesId))?.title;
  const [box, setBox] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const fill = roleFill(m.role, boot.roles.find((r) => r.name === m.role)?.color);
  const mine = me?.id === m.startedById;
  // A tournament match opens for anyone signed in: its players to play it, everyone else to watch.
  const opens = mine || (m.seriesId != null && !!me);
  const plays = mine || me?.id === m.player1Id || me?.id === m.player2Id;
  const time = mins === 0 ? 'just started' : `${mins} min`;
  const nameOf = (id: number) => boot.core.members.find((x) => x.userId === id)?.name ?? '?';
  const heroOf = (id: number) => boot.heroes.find((h) => h.id === id);
  const side = (playerId: number, heroId: number, right?: boolean) => {
    const hero = heroOf(heroId);
    return (
      <View style={[styles.side, right && styles.right]}>
        {hero && <HeroTile bare name={hero.name} fill={roleFill(hero.primaryRole, boot.roles.find((r) => r.name === hero.primaryRole)?.color)} size={40} portraitId={hero.hasPortrait ? hero.id : null} />}
        <View style={[styles.flex, right && styles.end]}>
          <Text fixed style={styles.name} numberOfLines={1}>{nameOf(playerId)}</Text>
          <Text variant="small" muted numberOfLines={1}>{hero?.name ?? ''}</Text>
        </View>
      </View>
    );
  };
  return (
    <Pressable
      disabled={!opens}
      accessibilityRole={opens ? 'button' : 'text'}
      accessibilityLabel={`Playing now, ${time}: ${nameOf(m.player1Id)} as ${heroOf(m.character1Id)?.name ?? 'a hero'} vs ${nameOf(m.player2Id)} as ${heroOf(m.character2Id)?.name ?? 'a hero'}. ${title ? `${title}, ` : ''}${m.role} round${!opens ? '' : plays ? '. Back to the match' : '. Watch it'}`}
      onPress={() => openMatch({ leagueId, role: m.role, left: m.player1Id, right: m.player2Id, series: m.seriesId ?? undefined }, false)}
      onLayout={(e) => setBox(e.nativeEvent.layout)}
      style={({ pressed }) => [styles.card, { borderColor: fill }, pressed && styles.pressed]}>
      <RoleSlice fill={fill} width={box.width} height={box.height} opacity={0.32} />
      <View style={styles.head}>
        <PulseDot />
        <Text variant="small" style={styles.now}>Playing now</Text>
        <Text variant="small" muted numberOfLines={1} style={styles.flex}>{`· ${title ?? `${m.role} round`}`}</Text>
        <Text variant="small" muted numeric>{time}</Text>
        {opens && (plays ? <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} /> : <Eye size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />)}
      </View>
      <View style={styles.duel}>
        {side(m.player1Id, m.character1Id)}
        <Text fixed style={styles.vs}>VS</Text>
        {side(m.player2Id, m.character2Id, true)}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm, marginTop: space.sm },
  card: { gap: space.sm, padding: space.md, borderRadius: radius.card, borderWidth: 1, backgroundColor: colors.surface, overflow: 'hidden' },
  pressed: { opacity: 0.85 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  now: { fontFamily: fonts.bold },
  flex: { flex: 1, minWidth: 0 },
  duel: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  side: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  right: { flexDirection: 'row-reverse' },
  end: { alignItems: 'flex-end' },
  name: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, color: colors.text, letterSpacing: 0.4 },
  vs: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, color: colors.text, transform: [{ skewX: '-8deg' }] },
});
