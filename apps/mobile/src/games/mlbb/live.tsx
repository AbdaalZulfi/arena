import { useQuery } from '@tanstack/react-query';
import { Play, Swords, X } from 'lucide-react-native';
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';

import { usePollWhenStreamDown } from '@/src/core/league/streamStatus';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useMatchesOn, useTournaments, type LiveSeries, type Series, type Tournament } from '@/src/core/tournaments/api';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { liveKey, liveMark, liveSince, type LiveMatch } from '@/src/games/mlbb/liveCache';
import { RoleSlice } from '@/src/games/mlbb/screens/MatchPoster';
import { usePicksOf } from '@/src/games/mlbb/tournaments/api';
import { MatchReveal } from '@/src/games/mlbb/tournaments/MatchReveal';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { PulseDot } from '@/src/ui/PulseDot';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

export type { LiveMatch } from '@/src/games/mlbb/liveCache';

/** As on the server: a match nobody saved or left isn't "now" after an hour. */
const MAX_AGE_MIN = 60;

const minutes = (m: LiveMatch, now: number) => Math.max(0, Math.floor((now - new Date(m.startedAt).getTime()) / 60_000));

/**
 * The league's matches being played right now, each as the server holds it (heroes, count so far, winner
 * mark). Read from the server once; from then on the event stream carries every change straight into
 * this list (liveCache), so nothing here asks again while the stream is up. Only with the stream down
 * does it look every few seconds. An answer is brought up to date with whatever arrived while it was on
 * its way, so it can never put an older picture over a newer one.
 */
export function useLiveList(leagueId: number | null) {
  const api = useApi();
  const poll = usePollWhenStreamDown(5_000);
  return useQuery({
    queryKey: liveKey(leagueId ?? 0),
    enabled: leagueId !== null,
    refetchInterval: poll,
    queryFn: async (): Promise<LiveMatch[]> => {
      const mark = liveMark(leagueId!);
      const { data, error } = await api.GET('/v1/mlbb/leagues/{leagueId}/matches/live', { params: { path: { leagueId: leagueId! } } });
      if (error || !data) throw new Error('Could not load the matches being played');
      return liveSince(leagueId!, mark, data);
    },
  });
}

/** Matches being played right now, with how long for; it ticks, so a forgotten one goes away by itself. */
export function useLiveMatches(leagueId: number | null): { match: LiveMatch; minutes: number }[] {
  const data = useLiveList(leagueId).data;
  const [now, setNow] = useState<number>(() => Date.now());
  const some = (data?.length ?? 0) > 0;
  useEffect(() => {
    setNow(Date.now());
    if (!some) return;
    const timer = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(timer);
  }, [data, some]);
  return useMemo(() => (data ?? []).map((match) => ({ match, minutes: minutes(match, now) })).filter((l) => l.minutes < MAX_AGE_MIN), [data, now]);
}

/** The tournament series being played right now. */
export function useLiveSeries(leagueId: number): number[] {
  return useLiveMatches(leagueId).flatMap((l) => (l.match.seriesId != null ? [l.match.seriesId] : []));
}

/** A tournament match with both heroes in and nobody playing it yet: yours, or (for the admin) anyone's. */
interface ReadyMatch {
  tournament: Tournament;
  series: Series;
  mine: boolean;
}

/**
 * Your tournament match that's ready to play: both heroes in (user decision 2026-12-14), not being played,
 * and you're not in another match. Yours first, in round order; the admin also gets anyone else's. It was
 * a card on the Play tab; now it's the first of the floating cards (owner 2026-12-19).
 */
function useReadyMatch(leagueId: number, playing: LiveMatch[]): ReadyMatch | null {
  const { me } = useSession();
  // Every live tournament: a Challenge can be live beside the tournament, and either can have your match.
  const lives = useTournaments(leagueId).data?.filter((t) => t.status === 'live') ?? [];
  const picks = usePicksOf(leagueId, lives.map((t) => t.id));
  if (!me) return null;
  if (playing.some((m) => m.player1Id === me.id || m.player2Id === me.id)) return null;
  const isMine = (s: Series) => s.player1Id === me.id || s.player2Id === me.id;
  const ready = lives
    .flatMap((tournament) => tournament.series.map((series) => ({ tournament, series, mine: isMine(series) })))
    .filter(({ series: s }) => s.winnerId == null && s.role != null && s.player1Id != null && s.player2Id != null)
    .filter(({ series: s }) => picks[s.id]?.[0] && picks[s.id]?.[1])
    .filter(({ series: s }) => !playing.some((m) => m.seriesId === s.id))
    .sort((x, y) => x.series.round - y.series.round || x.series.slot - y.series.slot);
  return ready.find((r) => r.mine) ?? (me.role === 'ADMIN' ? ready[0] : undefined) ?? null;
}

/**
 * What's on, two cards at most: your match that's ready to play, the matches being played, the tournament
 * matches being picked for. And a word for that set.
 */
function useWhatsOn(leagueId: number) {
  const all = useLiveMatches(leagueId);
  const ready = useReadyMatch(leagueId, all.map((l) => l.match));
  const at = useMatchesOn(leagueId).data ?? [];
  const room = ready ? 1 : 2;
  const live = all.slice(0, room);
  // A tournament match with a player at it whose game hasn't started: they're picking.
  const picking = at
    .filter((m) => m.seriesId !== ready?.series.id && !all.some((l) => l.match.seriesId === m.seriesId))
    .slice(0, room - live.length);
  const on = [...(ready ? [`r${ready.series.id}`] : []), ...live.map((l) => `m${l.match.id}`), ...picking.map((m) => `s${m.seriesId}`)].join(',');
  return { ready, live, picking, on };
}

// What was on when the cards were put away (null: they're out). Kept outside any one component, since the
// cards float over the app and the icon that brings them back is in every tab's header. Anything else
// being on than what was put away brings the cards back by itself.
let putAwayOn: string | null = null;
const putAwayWatchers = new Set<() => void>();
const putAwayNow = () => putAwayOn;
function watchPutAway(watcher: () => void) {
  putAwayWatchers.add(watcher);
  return () => void putAwayWatchers.delete(watcher);
}
function putAway(on: string | null) {
  putAwayOn = on;
  putAwayWatchers.forEach((w) => w());
}

/** In the header while the cards are put away and something is on: brings them back. */
export function PlayingNowIcon({ leagueId, color = colors.text }: { leagueId: number; /** The header's ink where it sits on a dark stage. */ color?: string }) {
  const { live, on } = useWhatsOn(leagueId);
  const closed = useSyncExternalStore(watchPutAway, putAwayNow);
  if (on === '' || closed !== on) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Show what's on now" hitSlop={4} onPress={() => putAway(null)}
      style={({ pressed }) => [styles.small, pressed && styles.smallPressed]}>
      <Swords size={iconSize.lg} strokeWidth={iconStroke} color={color} />
      <View style={styles.dot}><PulseDot color={live.length > 0 ? undefined : colors.pending} /></View>
    </Pressable>
  );
}

/**
 * Playing now, floated over the whole app (user request 2026-12-16; off the Play tab 2026-12-19): who's
 * on, with which heroes and the count so far. The same card on every screen size (a smaller one for phones
 * was tried and dropped, owner 2026-12-20). Anyone who plays in the league can tap into a match off the wheel and keep score with whoever started it; a tournament match opens for everyone, to
 * watch (owner 2026-12-19), and shows here from the moment a player is at it, before its heroes are in.
 *
 * It can be put away (owner 2026-12-19: "I can dismiss it ... and it's gonna be much smaller as an icon"):
 * the X on a card leaves an icon in the header (PlayingNowIcon) that brings the cards back. They also come
 * back by themselves when something new is on, and when the app is opened again.
 */
export function PlayingNow({ leagueId, boot }: { leagueId: number; boot: MlbbBootstrap }) {
  const { ready, live, picking, on } = useWhatsOn(leagueId);
  const closed = useSyncExternalStore(watchPutAway, putAwayNow);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') putAway(null);
    });
    return () => sub.remove();
  }, []);
  if (on === '' || closed === on) return null;
  const close = () => putAway(on);
  return (
    <View style={styles.list}>
      {ready && <ReadyCard leagueId={leagueId} boot={boot} ready={ready} onClose={close} />}
      {live.map((l) => (
        <LiveCard key={l.match.id} leagueId={leagueId} boot={boot} match={l.match} minutes={l.minutes} onClose={close} />
      ))}
      {picking.map((m) => <PickingCard key={m.seriesId} leagueId={leagueId} boot={boot} on={m} onClose={close} />)}
    </View>
  );
}

/** Puts the cards away. It sits over a card's top right corner, beside the card and not in it: a button can't hold a button. */
function Close({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Hide" hitSlop={12} onPress={onPress} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
      <X size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
    </Pressable>
  );
}

/**
 * A card's top row: a blinking dot (green: being played, yellow: not started yet), what's happening in
 * words, and what it is in grey (the tournament, or the role's round).
 */
function Head({ word, what, dot, time }: { word: string; what: string; dot?: string; time?: string }) {
  return (
    <View style={styles.head}>
      <PulseDot color={dot} />
      <Text variant="small" style={styles.now}>{word}</Text>
      <Text variant="small" muted numberOfLines={1} style={styles.flex}>{`· ${what}`}</Text>
      {time ? <Text variant="small" muted numeric>{time}</Text> : null}
    </View>
  );
}

/** Where a hero's portrait goes before the game starts: nobody else is told the pick yet (owner 2026-12-20: "a question mark in the middle"). */
function Unknown() {
  return (
    <View style={styles.unknown}>
      <Text fixed style={styles.mark}>?</Text>
    </View>
  );
}

/** One side of a card: the hero's tile, or the question mark, then the player's name over a line about them. */
function Side({ tile, name, line, right }: { tile: ReactNode; name: string; line?: string; right?: boolean }) {
  return (
    <View style={[styles.side, right && styles.right]}>
      {tile}
      <View style={[styles.flex, right && styles.end]}>
        <Text fixed style={styles.name} numberOfLines={1}>{name}</Text>
        {line ? <Text variant="small" muted numberOfLines={1}>{line}</Text> : null}
      </View>
    </View>
  );
}

/**
 * Your tournament match with both heroes in: the two players and a play button between them. A tap goes
 * straight into the match, behind its reveal.
 */
function ReadyCard({ leagueId, boot, ready, onClose }: { leagueId: number; boot: MlbbBootstrap; ready: ReadyMatch; onClose: () => void }) {
  const openMatch = useOpenMatch(MatchReveal);
  const [box, setBox] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const { tournament, series: s, mine } = ready;
  const fill = roleFill(s.role ?? '', boot.roles.find((r) => r.name === s.role)?.color);
  const nameOf = (id: number | null | undefined) => boot.core.members.find((x) => x.userId === id)?.name ?? '?';
  return (
    <View>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${mine ? 'Your tournament match' : 'Tournament match'}, ${tournament.title}: ${nameOf(s.player1Id)} vs ${nameOf(s.player2Id)}, ${s.role} round. Both heroes in. Play it`}
      onPress={() => openMatch({ leagueId, role: s.role ?? '', left: s.player1Id!, right: s.player2Id!, series: s.id }, true)}
      onLayout={(e) => setBox(e.nativeEvent.layout)}
      style={({ pressed }) => [styles.card, { borderColor: fill }, pressed && styles.pressed]}>
      <RoleSlice fill={fill} width={box.width} height={box.height} opacity={0.32} />
      <Head word="Ready to play" what={tournament.title} dot={colors.pending} />
      <View style={styles.duel}>
        <Side tile={<Unknown />} name={nameOf(s.player1Id)} line="Picked" />
        <View style={styles.play}>
          <Play size={14} strokeWidth={2.5} color={colors.onAccent} fill={colors.onAccent} />
        </View>
        <Side tile={<Unknown />} name={nameOf(s.player2Id)} line="Picked" right />
      </View>
    </Pressable>
    <Close onPress={onClose} />
    </View>
  );
}

/** A tournament match its players are at, before the game starts: who's there, and a tap to watch (or, if it's yours, to play). */
function PickingCard({ leagueId, boot, on, onClose }: { leagueId: number; boot: MlbbBootstrap; on: LiveSeries; onClose: () => void }) {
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
  return (
    <View>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Picking now, ${tournament.title}: ${nameOf(s.player1Id)}, ${said(s.player1Id).toLowerCase()}, vs ${nameOf(s.player2Id)}, ${said(s.player2Id).toLowerCase()}. ${mine ? 'Open your match' : 'Watch it'}`}
      onPress={() => openMatch({ leagueId, role: s.role ?? '', left: s.player1Id!, right: s.player2Id!, series: s.id }, false)}
      onLayout={(e) => setBox(e.nativeEvent.layout)}
      style={({ pressed }) => [styles.card, { borderColor: fill }, pressed && styles.pressed]}>
      <RoleSlice fill={fill} width={box.width} height={box.height} opacity={0.32} />
      <Head word="Picking now" what={tournament.title} dot={colors.pending} />
      <View style={styles.duel}>
        <Side tile={<Unknown />} name={nameOf(s.player1Id)} line={said(s.player1Id)} />
        <Text fixed style={styles.vs}>VS</Text>
        <Side tile={<Unknown />} name={nameOf(s.player2Id)} line={said(s.player2Id)} right />
      </View>
    </Pressable>
    <Close onPress={onClose} />
    </View>
  );
}

function LiveCard({ leagueId, boot, match: m, minutes: mins, onClose }: { leagueId: number; boot: MlbbBootstrap; match: LiveMatch; minutes: number; onClose: () => void }) {
  const { me } = useSession();
  const openMatch = useOpenMatch(undefined);
  const tournaments = useTournaments(m.seriesId != null ? leagueId : null);
  const title = tournaments.data?.find((t) => t.series.some((s) => s.id === m.seriesId))?.title;
  const [box, setBox] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const fill = roleFill(m.role, boot.roles.find((r) => r.name === m.role)?.color);
  // A tournament match is its two players' and the admin's to score, and everyone else's to watch; a
  // match off the wheel is scored by anyone who plays in the league (one phone, or several, keep count).
  const member = !!me && boot.core.members.some((x) => x.userId === me.id);
  const plays = !!me && (me.id === m.player1Id || me.id === m.player2Id || (m.seriesId != null ? me.role === 'ADMIN' : member));
  const opens = plays || (m.seriesId != null && !!me);
  const nameOf = (id: number) => boot.core.members.find((x) => x.userId === id)?.name ?? '?';
  const heroOf = (id: number) => boot.heroes.find((h) => h.id === id);
  const side = (playerId: number, heroId: number, right?: boolean) => {
    const hero = heroOf(heroId);
    const tile = hero
      ? <HeroTile bare name={hero.name} fill={roleFill(hero.primaryRole, boot.roles.find((r) => r.name === hero.primaryRole)?.color)} size={TILE} portraitId={hero.hasPortrait ? hero.id : null} />
      : <Unknown />;
    return <Side tile={tile} name={nameOf(playerId)} line={hero?.name} right={right} />;
  };
  return (
    <View>
    <Pressable
      disabled={!opens}
      accessibilityRole={opens ? 'button' : 'text'}
      accessibilityLabel={`Playing now: ${nameOf(m.player1Id)} as ${heroOf(m.character1Id)?.name ?? 'a hero'}, ${m.kills1}, vs ${nameOf(m.player2Id)} as ${heroOf(m.character2Id)?.name ?? 'a hero'}, ${m.kills2}. ${title ? `${title}, ` : ''}${m.role} round${!opens ? '' : plays ? '. Back to the match' : '. Watch it'}`}
      onPress={() => openMatch({ leagueId, role: m.role, left: m.player1Id, right: m.player2Id, series: m.seriesId ?? undefined }, false)}
      onLayout={(e) => setBox(e.nativeEvent.layout)}
      style={({ pressed }) => [styles.card, { borderColor: fill }, pressed && styles.pressed]}>
      <RoleSlice fill={fill} width={box.width} height={box.height} opacity={0.32} />
      <Head word="Playing now" what={title ?? `${m.role} round`} time={mins === 0 ? 'just started' : `${mins} min`} />
      <View style={styles.duel}>
        {side(m.player1Id, m.character1Id)}
        {/* The count as it stands, moving as it's tapped on the match's own page. */}
        <Text fixed numeric style={styles.vs}>{`${m.kills1} - ${m.kills2}`}</Text>
        {side(m.player2Id, m.character2Id, true)}
      </View>
    </Pressable>
    <Close onPress={onClose} />
    </View>
  );
}

/** A hero's tile on a card, and the question mark that stands in for it. */
const TILE = 40;

const styles = StyleSheet.create({
  list: { gap: space.sm, borderRadius: radius.card, boxShadow: '0 12px 32px rgba(0,0,0,0.45)' } as object,
  small: { width: space.touch, height: space.touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control },
  smallPressed: { backgroundColor: colors.surfaceRaised },
  dot: { position: 'absolute', top: 7, right: 5 },
  close: { position: 'absolute', top: space.md + 1, right: space.md },
  play: { width: 32, height: 32, borderRadius: radius.full, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  unknown: { width: TILE, height: TILE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  mark: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.textMuted },
  card: { gap: space.sm, padding: space.md, borderRadius: radius.card, borderWidth: 1, backgroundColor: colors.surface, overflow: 'hidden' },
  pressed: { opacity: 0.85 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingRight: iconSize.sm + space.sm },
  now: { fontFamily: fonts.bold },
  flex: { flex: 1, minWidth: 0 },
  duel: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  side: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  right: { flexDirection: 'row-reverse' },
  end: { alignItems: 'flex-end' },
  name: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, color: colors.text, letterSpacing: 0.4 },
  vs: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, color: colors.text, transform: [{ skewX: '-8deg' }] },
});
