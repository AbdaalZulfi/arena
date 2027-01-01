import { useQuery } from '@tanstack/react-query';
import { Play, Swords } from 'lucide-react-native';
import { useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, ReduceMotion, ZoomIn, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Pattern, Polygon, Stop } from 'react-native-svg';

import { usePollWhenStreamDown } from '@/src/core/league/streamStatus';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useMatchesOn, useTournaments, type LiveSeries, type Series, type Tournament } from '@/src/core/tournaments/api';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { liveKey, liveMark, liveSince, type LiveMatch } from '@/src/games/mlbb/liveCache';
import { DIAGONAL } from '@/src/games/mlbb/screens/MatchPoster';
import { usePicksOf } from '@/src/games/mlbb/tournaments/api';
import { MatchReveal } from '@/src/games/mlbb/tournaments/MatchReveal';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, iconSize, iconStroke, palettes, radius, space } from '@/src/theme/tokens';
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

// What was on when the cards went up into the icon (null: they're out). Kept outside any one component, since the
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

/** How long the cards stay before they go up into the header's icon (owner 2027-01-01: "3 seconds or 2 seconds"; five was "too much time"). */
const SHOW_MS = 2000;

/** In the header while the cards are put away and something is on: brings them back, for another two seconds. */
export function PlayingNowIcon({ leagueId, color = colors.text }: { leagueId: number; /** The header's ink where it sits on a dark stage. */ color?: string }) {
  const { live, on } = useWhatsOn(leagueId);
  const closed = useSyncExternalStore(watchPutAway, putAwayNow);
  if (on === '' || closed !== on) return null;
  return (
    // It arrives as the cards reach it.
    <Animated.View entering={ZoomIn.duration(220)}>
      <Pressable accessibilityRole="button" accessibilityLabel="Show what's on now" hitSlop={4} onPress={() => putAway(null)}
        style={({ pressed }) => [styles.small, pressed && styles.smallPressed]}>
        <Swords size={iconSize.lg} strokeWidth={iconStroke} color={color} />
        <View style={styles.dot}><PulseDot color={live.length > 0 ? undefined : colors.pending} /></View>
      </Pressable>
    </Animated.View>
  );
}

/**
 * Playing now, floated over the whole app (user request 2026-12-16; off the Play tab 2026-12-19): who's
 * on and the count so far. The same cards on every screen size. Anyone who plays in the league can tap into
 * a match off the dice and keep score with whoever started it; a tournament match opens for everyone, to
 * watch (owner 2026-12-19), and shows here from the moment a player is at it, before its heroes are in.
 *
 * They don't stay (owner 2026-12-31: lying over the dice table until the X was pressed "fucks up the whole
 * thing"): they show for two seconds (five until 2027-01-01), a line along the
 * bottom running out, then go up into an icon in the header (PlayingNowIcon) that brings them back for another two. A swipe towards the screen's edge
 * sends them there sooner. They come by themselves when something new is on and when the app is opened again.
 */
export function PlayingNow({ leagueId, boot }: { leagueId: number; boot: MlbbBootstrap }) {
  const { ready, live, picking, on } = useWhatsOn(leagueId);
  const closed = useSyncExternalStore(watchPutAway, putAwayNow);
  // Phones have them under the header and send them up; big screens have them in the bottom corner and send them down.
  const { wide } = useLayout();
  const [box, setBox] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  /** 0 to 1 as they arrive. */
  const seen = useSharedValue<number>(0);
  /** 0 to 1 as they go to the icon. */
  const away = useSharedValue<number>(0);
  const drag = useSharedValue<number>(0);
  /** How much of the two seconds is left, 1 to 0. */
  const left = useSharedValue<number>(1);
  const shown = on !== '' && closed !== on;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') putAway(null);
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!shown) return;
    away.value = 0;
    drag.value = 0;
    seen.value = 0;
    seen.value = withTiming(1, { duration: 220 });
    // The line is the clock, so it runs with reduced motion too.
    left.value = 1;
    left.value = withTiming(0, { duration: SHOW_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
    const timer = setTimeout(() => {
      away.value = withTiming(1, { duration: 260, easing: Easing.in(Easing.quad) }, (done) => {
        if (done) runOnJS(putAway)(on);
      });
    }, SHOW_MS);
    return () => clearTimeout(timer);
  }, [shown, on, seen, away, drag, left]);
  const swipe = useMemo(() => Gesture.Pan()
    .activeOffsetY(wide ? 10 : -10)
    .failOffsetX([-24, 24])
    .onUpdate((e) => {
      drag.value = wide ? Math.max(0, e.translationY) : Math.min(0, e.translationY);
    })
    .onEnd((e) => {
      const far = wide ? drag.value > 28 || e.velocityY > 600 : drag.value < -28 || e.velocityY < -600;
      if (!far) {
        drag.value = withSpring(0);
        return;
      }
      drag.value = withTiming(wide ? 90 : -90, { duration: 160 });
      seen.value = withTiming(0, { duration: 160 }, (done) => {
        if (done) runOnJS(putAway)(on);
      });
    }), [wide, on, drag, seen]);
  const style = useAnimatedStyle(() => {
    const a = away.value;
    // The icon is in the header, up and to the right of a phone's cards; a big screen's cards just sink.
    const x = wide ? 0 : box.width * 0.22;
    const y = wide ? 24 : -(box.height / 2 + 37);
    return {
      opacity: seen.value * (1 - a),
      transform: [{ translateX: a * x }, { translateY: (1 - seen.value) * (wide ? 22 : -22) + drag.value + a * y }, { scale: wide ? 1 : 1 - 0.9 * a }],
    };
  });
  if (!shown) return null;
  return (
    <GestureDetector gesture={swipe}>
      <Animated.View style={[styles.list, style]} onLayout={(e) => setBox(e.nativeEvent.layout)}>
        {ready && <ReadyCard leagueId={leagueId} boot={boot} ready={ready} left={left} />}
        {live.map((l) => (
          <LiveCard key={l.match.id} leagueId={leagueId} boot={boot} match={l.match} minutes={l.minutes} left={left} />
        ))}
        {picking.map((m) => <PickingCard key={m.seriesId} leagueId={leagueId} boot={boot} on={m} left={left} />)}
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * The plate's own colours: it is ink on every theme, like a stage, with the round's colour as its left
 * half (owner 2026-12-31, the "versus plate": no box, no question-mark tiles, no X).
 */
const PLATE = { ink: '#0B1120', text: '#F9FAFB', grey: '#AEB6C4', sub: '#D5DAE2', shade: '#05070D' } as const;
/**
 * The round's colour as the plate wears it: mixed towards the ink only as far as white words need to
 * read on it (4.5 to 1), so the red stays as it is and the pale cyan and mint come down.
 */
function plateFill(fill: string): string {
  const n = parseInt(fill.replace('#', ''), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const ink = [11, 17, 32];
  const light = (c: number[]) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  for (let t = 0; t <= 0.7; t += 0.05) {
    const mixed = rgb.map((v, i) => Math.round(v + (ink[i]! - v) * t));
    if (1.05 / (light(mixed) + 0.05) >= 4.5 || t > 0.66) return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  }
  return fill;
}

/** How much of two opposite corners is cut off. */
const CUT = 10;

/** The plate itself: ink with two corners cut, and the round's colour on the left of the diagonal with print dots and a little shade. */
function PlateBack({ fill, width: w, height: h }: { fill: string; width: number; height: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (w === 0 || h === 0) return null;
  const half = `${CUT},0 ${w * DIAGONAL.top},0 ${w * DIAGONAL.bottom},${h} 0,${h} 0,${CUT}`;
  return (
    <Svg style={StyleSheet.absoluteFill} width={w} height={h} pointerEvents="none">
      <Defs>
        <LinearGradient id={`s${id}`} x1="0" y1="0" x2={w * DIAGONAL.top} y2="0" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={PLATE.shade} stopOpacity="0" />
          <Stop offset="1" stopColor={PLATE.shade} stopOpacity="0.24" />
        </LinearGradient>
        <Pattern id={`d${id}`} width="6" height="6" patternUnits="userSpaceOnUse">
          <Circle cx="3" cy="3" r="1.1" fill={PLATE.shade} fillOpacity="0.28" />
        </Pattern>
      </Defs>
      <Path d={`M${CUT} 0H${w}V${h - CUT}L${w - CUT} ${h}H0V${CUT}Z`} fill={PLATE.ink} />
      <Polygon points={half} fill={plateFill(fill)} />
      <Polygon points={half} fill={`url(#s${id})`} />
      <Polygon points={half} fill={`url(#d${id})`} />
    </Svg>
  );
}

/** The two seconds, as a line along the plate's bottom that runs out. */
function TimeLeft({ left }: { left: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: left.value }] }));
  return <Animated.View pointerEvents="none" style={[styles.time, style]} />;
}

/** One side of a plate: the player's name over a line about them. */
function Side({ name, line, right }: { name: string; line?: string; right?: boolean }) {
  return (
    <View style={[styles.side, right && styles.end]}>
      <Text fixed style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{name}</Text>
      {line ? <Text fixed variant="small" numberOfLines={1} color={right ? PLATE.grey : PLATE.sub}>{line}</Text> : null}
    </View>
  );
}

/**
 * A plate: a blinking dot (green: being played, yellow: not started yet) and what's happening in words,
 * what it is in grey at the right (the tournament, or the role's round), then the two players either
 * side of what's between them.
 */
function Plate({ fill, word, what, dot, left: a, right: b, mid, timeLeft, label, onPress, disabled }: {
  fill: string;
  word: string;
  what: string;
  /** The dot's colour; green when left out. */
  dot?: string;
  left: { name: string; line?: string };
  right: { name: string; line?: string };
  mid: ReactNode;
  timeLeft: SharedValue<number>;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const [box, setBox] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole={disabled ? 'text' : 'button'}
      accessibilityLabel={label}
      onPress={onPress}
      onLayout={(e) => setBox(e.nativeEvent.layout)}
      style={({ pressed }) => [styles.plate, pressed && styles.pressed]}>
      <PlateBack fill={fill} width={box.width} height={box.height} />
      <View style={styles.head}>
        <PulseDot color={dot ?? palettes.dark.ok} />
        <Text fixed variant="small" color={PLATE.text} style={styles.now}>{word}</Text>
        <Text fixed variant="small" color={PLATE.grey} numberOfLines={1} style={styles.what}>{what}</Text>
      </View>
      <View style={styles.duel}>
        <Side name={a.name} line={a.line} />
        {mid}
        <Side name={b.name} line={b.line} right />
      </View>
      <TimeLeft left={timeLeft} />
    </Pressable>
  );
}

/**
 * Your tournament match with both heroes in: the two players and a play button between them. A tap goes
 * straight into the match, behind its reveal.
 */
function ReadyCard({ leagueId, boot, ready, left }: { leagueId: number; boot: MlbbBootstrap; ready: ReadyMatch; left: SharedValue<number> }) {
  const openMatch = useOpenMatch(MatchReveal);
  const { tournament, series: s, mine } = ready;
  const nameOf = (id: number | null | undefined) => boot.core.members.find((x) => x.userId === id)?.name ?? '?';
  return (
    <Plate
      fill={roleFill(s.role ?? '', boot.roles.find((r) => r.name === s.role)?.color)}
      word="Ready to play"
      what={tournament.title}
      dot={palettes.dark.pending}
      left={{ name: nameOf(s.player1Id) }}
      right={{ name: nameOf(s.player2Id) }}
      mid={
        <View style={styles.play}>
          <View style={styles.upright}><Play size={14} strokeWidth={2.5} color={PLATE.ink} fill={PLATE.ink} /></View>
        </View>
      }
      timeLeft={left}
      label={`${mine ? 'Your tournament match' : 'Tournament match'}, ${tournament.title}: ${nameOf(s.player1Id)} vs ${nameOf(s.player2Id)}, ${s.role} round. Both heroes in. Play it`}
      onPress={() => openMatch({ leagueId, role: s.role ?? '', left: s.player1Id!, right: s.player2Id!, series: s.id }, true)}
    />
  );
}

/** A tournament match its players are at, before the game starts: who's there, and a tap to watch (or, if it's yours, to play). */
function PickingCard({ leagueId, boot, on, left }: { leagueId: number; boot: MlbbBootstrap; on: LiveSeries; left: SharedValue<number> }) {
  const { me } = useSession();
  const openMatch = useOpenMatch(undefined);
  const tournament = useTournaments(leagueId).data?.find((t) => t.id === on.tournamentId);
  const s = tournament?.series.find((x) => x.id === on.seriesId);
  if (!tournament || !s || s.winnerId != null || s.player1Id == null || s.player2Id == null) return null;
  const mine = me?.id === s.player1Id || me?.id === s.player2Id;
  const nameOf = (id: number) => boot.core.members.find((x) => x.userId === id)?.name ?? '?';
  const said = (id: number) => (on.here.includes(id) ? 'Here' : 'Not here');
  return (
    <Plate
      fill={roleFill(s.role ?? '', boot.roles.find((r) => r.name === s.role)?.color)}
      word="Picking now"
      what={tournament.title}
      dot={palettes.dark.pending}
      left={{ name: nameOf(s.player1Id), line: said(s.player1Id) }}
      right={{ name: nameOf(s.player2Id), line: said(s.player2Id) }}
      mid={<Text fixed style={styles.vs}>VS</Text>}
      timeLeft={left}
      label={`Picking now, ${tournament.title}: ${nameOf(s.player1Id)}, ${said(s.player1Id).toLowerCase()}, vs ${nameOf(s.player2Id)}, ${said(s.player2Id).toLowerCase()}. ${mine ? 'Open your match' : 'Watch it'}`}
      onPress={() => openMatch({ leagueId, role: s.role ?? '', left: s.player1Id!, right: s.player2Id!, series: s.id }, false)}
    />
  );
}

function LiveCard({ leagueId, boot, match: m, minutes: mins, left }: { leagueId: number; boot: MlbbBootstrap; match: LiveMatch; minutes: number; left: SharedValue<number> }) {
  const { me } = useSession();
  const openMatch = useOpenMatch(undefined);
  const tournaments = useTournaments(m.seriesId != null ? leagueId : null);
  const title = tournaments.data?.find((t) => t.series.some((s) => s.id === m.seriesId))?.title;
  // A tournament match is its two players' and the admin's to score, and everyone else's to watch; a
  // match off the dice is scored by anyone who plays in the league (one phone, or several, keep count).
  const member = !!me && boot.core.members.some((x) => x.userId === me.id);
  const plays = !!me && (me.id === m.player1Id || me.id === m.player2Id || (m.seriesId != null ? me.role === 'ADMIN' : member));
  const opens = plays || (m.seriesId != null && !!me);
  const nameOf = (id: number) => boot.core.members.find((x) => x.userId === id)?.name ?? '?';
  const heroOf = (id: number) => boot.heroes.find((h) => h.id === id)?.name;
  return (
    <Plate
      fill={roleFill(m.role, boot.roles.find((r) => r.name === m.role)?.color)}
      word="Playing now"
      what={`${title ?? `${m.role} round`} · ${mins === 0 ? 'just started' : `${mins} min`}`}
      left={{ name: nameOf(m.player1Id), line: heroOf(m.character1Id) }}
      right={{ name: nameOf(m.player2Id), line: heroOf(m.character2Id) }}
      // The count as it stands, moving as it's tapped on the match's own page.
      mid={<Text fixed numeric style={styles.vs}>{`${m.kills1} - ${m.kills2}`}</Text>}
      timeLeft={left}
      disabled={!opens}
      label={`Playing now: ${nameOf(m.player1Id)} as ${heroOf(m.character1Id) ?? 'a hero'}, ${m.kills1}, vs ${nameOf(m.player2Id)} as ${heroOf(m.character2Id) ?? 'a hero'}, ${m.kills2}. ${title ? `${title}, ` : ''}${m.role} round${!opens ? '' : plays ? '. Back to the match' : '. Watch it'}`}
      onPress={() => openMatch({ leagueId, role: m.role, left: m.player1Id, right: m.player2Id, series: m.seriesId ?? undefined }, false)}
    />
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  small: { width: space.touch, height: space.touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control },
  smallPressed: { backgroundColor: colors.surfaceRaised },
  dot: { position: 'absolute', top: 7, right: 5 },
  plate: { paddingTop: 9, paddingHorizontal: 14, paddingBottom: space.md, boxShadow: '0 10px 24px rgba(0,0,0,0.45)' } as object,
  pressed: { opacity: 0.85 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  now: { fontFamily: fonts.bold },
  what: { flex: 1, minWidth: 0, textAlign: 'right' },
  duel: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  side: { flex: 1, minWidth: 0 },
  end: { alignItems: 'flex-end' },
  name: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: PLATE.text, letterSpacing: 0.6 },
  vs: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: PLATE.text, transform: [{ skewX: '-8deg' }] },
  play: { width: 42, height: 28, backgroundColor: PLATE.text, alignItems: 'center', justifyContent: 'center', transform: [{ skewX: '-14deg' }] },
  upright: { transform: [{ skewX: '14deg' }] },
  // It stops where the bottom right corner is cut.
  time: { position: 'absolute', left: 0, right: CUT, bottom: 0, height: 3, backgroundColor: PLATE.text, transformOrigin: 'left' },
});
