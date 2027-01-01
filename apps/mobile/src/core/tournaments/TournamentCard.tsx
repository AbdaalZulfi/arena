import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Crown } from 'lucide-react-native';
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useCards, type Card } from '@/src/core/cards/api';
import { CardViewer } from '@/src/core/cards/CardViewer';
import { outline } from '@/src/core/cards/outline';
import { CARD_RATIO, KIND_COLOURS, PowerCardLite } from '@/src/core/cards/PowerCard';
import { entriesOpen, FORMAT_NAMES, nextSeries, useTournamentAction, type Tournament } from '@/src/core/tournaments/api';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import { seriesAction, useReadiness } from '@/src/core/tournaments/readiness';
import { gameModules } from '@/src/games/registry';
import { useLayout } from '@/src/theme/layout';
import { fonts, iconStroke, palettes, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * Each type's picture, made in Blender (owner 2027-01-01: "the image should say it all"): one thing, close up on
 * the left, with room on the right for the power card. Twice as wide as tall for tablets and desktops.
 */
const ART: Record<string, { phone: number; wide: number } | undefined> = {
  lucky_lives: { phone: require('@/assets/tournaments/lucky_lives.webp') as number, wide: require('@/assets/tournaments/lucky_lives-wide.webp') as number },
  climb: { phone: require('@/assets/tournaments/climb.webp') as number, wide: require('@/assets/tournaments/climb-wide.webp') as number },
  round_robin: { phone: require('@/assets/tournaments/round_robin.webp') as number, wide: require('@/assets/tournaments/round_robin-wide.webp') as number },
  double_elim: { phone: require('@/assets/tournaments/double_elim.webp') as number, wide: require('@/assets/tournaments/double_elim-wide.webp') as number },
  king_of_the_hill: { phone: require('@/assets/tournaments/king_of_the_hill.webp') as number, wide: require('@/assets/tournaments/king_of_the_hill-wide.webp') as number },
  challenge: { phone: require('@/assets/tournaments/challenge.webp') as number, wide: require('@/assets/tournaments/challenge-wide.webp') as number },
};
/** The pictures' height over their width, and how tall a wide one may get on a large screen. */
const PHONE_RATIO = 780 / 1080, WIDE_RATIO = 860 / 1800, WIDE_MAX = 400;

// The pictures are lit in the dark, so the card is dark in both themes, like a power card.
const dark = palettes.dark;
const STAGE = '#0E1524';
const STEEL = '#E5E7EB';
const FACE = 32;

/** The largest size, up to `most`, at which every line fits `room` in Bebas Neue. */
function fitted(lines: string[], room: number, most: number): number {
  const widest = Math.max(...lines.map((l) => outline(l, 100, { letterSpacing: 2 }).width));
  return Math.floor(Math.min(most, widest > 0 ? (room * 100) / widest : most));
}

/**
 * The tournament that's on, as a poster (PLAN.md 8, owner 2027-01-01): the type's picture with the real power card
 * standing beside it, the type small in one corner and how many are in in the other, the title they play for in big words, and one row with the
 * faces, who defends and the one action. The power card opens on a tap; the rest opens the tournament.
 */
export function TournamentCard({ format, live, when, lines, powerUp = null, faces, holder = null, who, corner, leagueId, gameId, nameOf, action, error, label, onOpen }: {
  format: string;
  live: boolean;
  /** When it starts by itself: "starts in 20m". */
  when?: string | null;
  /** The title played for; a Challenge has two. */
  lines: string[];
  powerUp?: Card | null;
  faces: number[];
  /** Who holds the title: a small crown over their face. */
  holder?: number | null;
  /** Who defends it, or who challenges whom. */
  who: string;
  /** The top right corner: "3 in", or a Challenge's "Best of 5". */
  corner: string;
  leagueId: number;
  gameId: string | undefined;
  nameOf: (id: number | null | undefined) => string;
  action?: ReactNode;
  error?: string | null;
  label: string;
  /** None when the card leads nowhere yet. */
  onOpen?: () => void;
}) {
  const { wide, pageWidth, gutter } = useLayout();
  // Gradient ids are page-wide on the web.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [w, setW] = useState<number>(wide ? 0 : pageWidth - gutter * 2);
  const [reading, setReading] = useState<boolean>(false);
  const Avatar = gameId ? gameModules[gameId]?.ProfileAvatar : undefined;
  const hue = powerUp ? KIND_COLOURS[powerUp.kind]?.mid : undefined;
  const art = ART[format];
  const tall = Math.round(wide ? Math.min(w * WIDE_RATIO, WIDE_MAX) : w * PHONE_RATIO);
  const pad = wide ? 24 : space.lg;
  const words = lines.join('\n');
  const size = useMemo(() => fitted(words.split('\n'), w - pad * 2, wide ? 84 : words.includes('\n') ? 44 : 58), [words, w, pad, wide]);
  // Small, clear of the picture (owner 2027-01-01: "the card is still huge").
  const cardW = Math.round(tall * 0.305);
  const cardAt = { right: Math.round(w * (wide ? 0.12 : 0.08)), top: Math.round((tall - cardW * CARD_RATIO) * 0.45) };

  return (
    <View style={[styles.card, { borderColor: hue ? `${hue}80` : dark.border }]} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width) - 2)}>
      {w > 0 && (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!onOpen} onPress={onOpen} style={({ pressed }) => pressed && styles.pressed}>
            <View style={{ height: tall }}>
              {art && <Image source={wide ? art.wide : art.phone} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ left: '50%', top: '35%' }} />}
              {/* The power-up's colour behind its card, and the picture melting into the card under it. */}
              <Svg style={StyleSheet.absoluteFill} width={w} height={tall + 1} pointerEvents="none">
                <Defs>
                  <LinearGradient id={`f${uid}`} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0.64" stopColor={STAGE} stopOpacity={0} />
                    <Stop offset="0.98" stopColor={STAGE} stopOpacity={1} />
                  </LinearGradient>
                  {hue && (
                    <RadialGradient id={`g${uid}`} gradientUnits="userSpaceOnUse" cx={w - cardAt.right - cardW / 2} cy={cardAt.top + (cardW * CARD_RATIO) / 2} r={cardW * 1.45}>
                      <Stop offset="0" stopColor={hue} stopOpacity={0.42} />
                      <Stop offset="1" stopColor={hue} stopOpacity={0} />
                    </RadialGradient>
                  )}
                </Defs>
                {hue && <Rect width={w} height={tall} fill={`url(#g${uid})`} />}
                <Rect width={w} height={tall + 1} fill={`url(#f${uid})`} />
              </Svg>
            </View>
            <View style={{ paddingHorizontal: pad }}>
              {lines.map((l) => (
                <Text key={l} fixed accessibilityRole="header" numberOfLines={1} style={[styles.title, { fontSize: size, lineHeight: Math.round(size * 1.06) }]}>{l}</Text>
              ))}
            </View>
            <View style={[styles.chip, styles.atRight]}>
              <Text variant="small" color={dark.text} numberOfLines={1}>{corner}</Text>
            </View>
            <View style={[styles.chip, styles.atLeft]}>
              {live && <View style={styles.liveDot} />}
              <Text variant="small" color={dark.text} numberOfLines={1}>{[FORMAT_NAMES[format] ?? format, when].filter(Boolean).join(' · ')}</Text>
            </View>
          </Pressable>
          {powerUp && (
            <Pressable accessibilityRole="button" accessibilityLabel={`Power-up: ${powerUp.name}. Read the card`} onPress={() => setReading(true)} hitSlop={space.sm}
              style={({ pressed }) => [styles.power, cardAt, pressed && styles.pressed]}>
              <PowerCardLite card={powerUp} width={cardW} />
            </Pressable>
          )}
          <View style={[styles.foot, { paddingHorizontal: pad, paddingBottom: pad }]}>
            <Pressable accessible={false} disabled={!onOpen} onPress={onOpen} style={styles.people}>
              {faces.map((id, i) => (
                <View key={id} style={[styles.face, i > 0 && styles.overlap]}>
                  {Avatar ? <Avatar leagueId={leagueId} userId={id} name={nameOf(id)} size={FACE} /> : <View style={styles.faceStub} />}
                  {id === holder && <View style={styles.crown}><Crown size={14} strokeWidth={iconStroke} color={STEEL} /></View>}
                </View>
              ))}
              <Text variant="label" color={dark.text} numberOfLines={2} style={[styles.say, faces.length > 0 && styles.beside]}>{who}</Text>
            </Pressable>
            {action}
          </View>
          {error && <Text variant="small" color={dark.danger} style={[styles.error, { paddingHorizontal: pad }]}>{error}</Text>}
        </>
      )}
      <CardViewer card={reading ? powerUp : null} onClose={() => setReading(false)} />
    </View>
  );
}

/** The card's one action: white, or quiet with a border. */
export function CardAction({ label, onPress, quiet, busy }: { label: string; onPress: () => void; quiet?: boolean; busy?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: !!busy }} disabled={busy} onPress={onPress}
      style={({ pressed }) => [styles.pill, quiet ? styles.pillQuiet : styles.pillMain, (pressed || busy) && styles.pressed]}>
      <Text variant="label" color={quiet ? dark.text : dark.onAccent}>{label}</Text>
    </Pressable>
  );
}

/** What stands where the action would be when there is nothing to do yet. */
export function CardNote({ children }: { children: string }) {
  return <Text variant="small" color={dark.textMuted}>{children}</Text>;
}

/** When it starts by itself: "starts in 1d 4h", "starts in 20m", "starting". Null while the admin hasn't set a time (no entry deadline, 2026-12-17). */
function startsIn(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'starting';
  // The last hour counts down by the second, said with its units (owner 2026-12-18 read "51:23" as hours).
  if (ms < 3_600_000) return `starts in ${Math.floor(ms / 60000)}m ${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}s`;
  const m = Math.floor(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return d > 0 ? `starts in ${d}d${h ? ` ${h}h` : ''}` : `starts in ${h}h`;
}

/** The tournament that's on, on Events: its card with Join, Leave or Play. */
export function OpenTournament({ tournament: t, leagueId, gameId, nameOf, canJoin, myId, isAdmin }: {
  tournament: Tournament;
  leagueId: number;
  gameId: string | undefined;
  nameOf: (id: number | null | undefined) => string;
  canJoin: boolean;
  myId: number | null;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const { wide } = useLayout();
  const act = useTournamentAction(leagueId);
  // One that starts by itself: its clock ticks.
  const [, setTick] = useState<number>(0);
  const ticking = t.status === 'announced' && !!(t.startsAt ?? t.joinBy);
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [ticking]);
  const deck = useCards(leagueId);
  const powerUp = deck.data?.find((c) => c.titleId === t.titleId) ?? null;
  const openMatch = useOpenMatch(gameId ? gameModules[gameId]?.MatchReveal : undefined);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const joined = myId !== null && t.entries.some((e) => e.userId === myId);
  const live = t.status === 'live';
  const next = live ? nextSeries(t, myId) : null;
  const { ready, step } = useReadiness(gameId, leagueId, live ? t.id : null);
  const does = next ? seriesAction(t, next, myId, isAdmin, !!step, ready) : null;
  const open = () => router.push(`/tournaments/${t.id}`);

  const toggle = async () => {
    setBusy(true);
    setError(null);
    setError(await act(t.id, joined ? 'leave' : 'join'));
    setBusy(false);
  };
  const play = () =>
    next &&
    openMatch({ leagueId, role: next.role ?? '', left: next.player1Id!, right: next.player2Id!, series: next.id }, !!ready?.[next.id]?.[0] && !!ready?.[next.id]?.[1]);

  const holder = t.defenderUserId ?? null;
  const defending = holder !== null && holder === myId;
  const who = holder === null ? 'Nobody holds it' : defending ? 'You defend it' : `${nameOf(holder)} defends it`;
  const inIt = t.entries.length === 0 ? 'Nobody in yet' : `${t.entries.length} in`;
  const when = live ? null : startsIn(t.startsAt ?? t.joinBy);
  // The holder first, so the crown is always among the faces shown.
  const faces = t.entries.map((e) => e.userId).sort((a, b) => Number(b === holder) - Number(a === holder)).slice(0, wide ? 6 : 3);

  return (
    <TournamentCard format={t.format} live={live} when={when} lines={[t.title]} powerUp={powerUp} faces={faces} holder={holder} who={who} corner={inIt}
      leagueId={leagueId} gameId={gameId} nameOf={nameOf} error={error} onOpen={open}
      label={`${t.title}, ${FORMAT_NAMES[t.format] ?? t.format}, ${live ? 'live' : (when ?? 'open to join')}, ${who}, ${inIt}. Open the tournament`}
      action={
        does === 'ready' ? <CardAction label={step?.verb ?? 'Play'} onPress={open} />
          : does === 'play' ? <CardAction label="Play" onPress={play} />
            : does === 'open' ? <CardAction label="Open" onPress={open} quiet />
              : does === 'wait' ? <CardNote>Waiting</CardNote>
                : canJoin && entriesOpen(t) && !defending ? <CardAction label={joined ? 'Leave' : 'Join'} onPress={() => void toggle()} quiet={joined} busy={busy} />
                  : null
      } />
  );
}

const styles = StyleSheet.create({
  // Squarer than the app's other cards (owner 2027-01-01: "a bit too rounded").
  card: { borderRadius: radius.control, borderWidth: 1, backgroundColor: STAGE, overflow: 'hidden' },
  pressed: { opacity: 0.8 },
  title: { fontFamily: fonts.display, letterSpacing: 0.5, color: dark.text },
  chip: { position: 'absolute', top: space.md, maxWidth: '68%', height: 26, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderRadius: radius.full, backgroundColor: 'rgba(11,17,32,0.72)' },
  atLeft: { left: space.md },
  atRight: { right: space.md },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: dark.danger },
  power: { position: 'absolute', transform: [{ rotate: '5deg' }], boxShadow: '0 10px 18px rgba(0, 0, 0, 0.5)' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.lg },
  people: { flex: 1, minHeight: space.touch, flexDirection: 'row', alignItems: 'center' },
  face: { borderRadius: radius.full, borderWidth: 2, borderColor: STAGE },
  overlap: { marginLeft: -12 },
  faceStub: { width: FACE, height: FACE, borderRadius: FACE / 2, backgroundColor: dark.surfaceRaised },
  crown: { position: 'absolute', left: 0, right: 0, top: -15, alignItems: 'center' },
  say: { flex: 1 },
  beside: { marginLeft: space.sm },
  pill: { minWidth: 84, height: space.touch, paddingHorizontal: space.lg, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  pillMain: { backgroundColor: dark.accent },
  pillQuiet: { backgroundColor: dark.surfaceRaised, borderWidth: 1, borderColor: dark.border },
  error: { paddingBottom: space.md },
});
