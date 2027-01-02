import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Crown } from 'lucide-react-native';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCards, type Card } from '@/src/core/cards/api';
import { outline } from '@/src/core/cards/outline';
import { CARD_RATIO, KIND_COLOURS } from '@/src/core/cards/PowerCard';
import { awaitsStake, entriesOpen, FORMAT_NAMES, headline, nextSeries, tookIt, useTournamentAction, wonBy, type Tournament } from '@/src/core/tournaments/api';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import { seriesAction, useReadiness } from '@/src/core/tournaments/readiness';
import { StakePick } from '@/src/core/tournaments/StakePick';
import { PHONE_RATIO, PowerUp, STAGE, STEEL, TypePicture } from '@/src/core/tournaments/TypePicture';
import { gameModules } from '@/src/games/registry';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, iconStroke, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** A wide picture's height over its width, and how tall it may get on a large screen. */
const WIDE_RATIO = 860 / 1800, WIDE_MAX = 400;

const FACE = 32;
const WON_FACE = 56, CROWN_W = 74;
// Made in Blender, the one from King of the Hill's peak.
const CROWN = require('@/assets/tournaments/crown.webp') as number;

/** The largest size, up to `most`, at which every line fits `room` in Bebas Neue. */
export function fitted(lines: string[], room: number, most: number): number {
  const widest = Math.max(...lines.map((l) => outline(l, 100, { letterSpacing: 2 }).width));
  return Math.floor(Math.min(most, widest > 0 ? (room * 100) / widest : most));
}

/**
 * The tournament that's on, as a poster (PLAN.md 8, owner 2027-01-01): the type's picture with the real power card
 * standing beside it, the type small in one corner and how many are in in the other, the title they play for in big words, and one row with the
 * faces, who defends and the one action. The power card opens on a tap; the rest opens the tournament.
 */
export function TournamentCard({ format, live, when, lines, powerUp = null, rival = null, faces, holder = null, who, corner, champion = null, cancelled = false, leagueId, gameId, nameOf, action, error, label, onOpen, width }: {
  format: string;
  live: boolean;
  /** When it starts by itself: "starts in 20m". */
  when?: string | null;
  /** The title played for; a Challenge its two players. */
  lines: string[];
  powerUp?: Card | null;
  /** A Challenge: the power-up of the challenger's title, standing on the left. */
  rival?: Card | null;
  faces: number[];
  /** Who holds the title: a small crown over their face. */
  holder?: number | null;
  /** Who defends it, or what a Challenge is for. */
  who: string;
  /** The top right corner: "3 in". */
  corner: string;
  /** Once it's won: the champion is the headline, their face beside it, the title tiny under it and a crown on the right (owner 2027-01-02). */
  champion?: number | null;
  /** Called off: laid out as a won one, so a list of them lines up, with the title as the headline, no face and no crown. */
  cancelled?: boolean;
  leagueId: number;
  gameId: string | undefined;
  nameOf: (id: number | null | undefined) => string;
  action?: ReactNode;
  error?: string | null;
  label: string;
  /** None when the card leads nowhere yet. */
  onOpen?: () => void;
  /** Its width when the page knows it (a list); otherwise the page's, or measured where that isn't it. */
  width?: number;
}) {
  const { wide, pageWidth, gutter } = useLayout();
  const [w, setW] = useState<number>(width !== undefined ? width - 2 : wide ? 0 : pageWidth - gutter * 2);
  const Avatar = gameId ? gameModules[gameId]?.ProfileAvatar : undefined;
  const hue = powerUp ? KIND_COLOURS[powerUp.kind]?.mid : undefined;
  const tall = Math.round(wide ? Math.min(w * WIDE_RATIO, WIDE_MAX) : w * PHONE_RATIO);
  const pad = wide ? 24 : space.lg;
  const words = lines.join('\n');
  // Once it's won the champion is the headline, and the title a small line under their name.
  const won = champion !== null, over = won || cancelled;
  const big = won ? nameOf(champion) : words;
  const size = useMemo(() => over ? fitted([big], w - pad * 2 - (won ? WON_FACE + CROWN_W + space.md * 2 : 0), wide ? 64 : 48)
    : fitted(big.split('\n'), w - pad * 2, wide ? 84 : big.includes('\n') ? 44 : 58), [big, w, pad, wide, won, over]);
  // The same line whatever size the name fits at, so two beside each other are as tall.
  const overLine = Math.round((wide ? 64 : 48) * 1.06);
  // Small, clear of the picture (owner 2027-01-01: "the card is still huge").
  const cardW = Math.round(tall * 0.305);
  const cardAt = { right: Math.round(w * (wide ? 0.12 : 0.08)), top: Math.round((tall - cardW * CARD_RATIO) * 0.45) };

  return (
    <View style={[styles.card, { borderColor: hue ? `${hue}80` : colors.border }]} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width) - 2)}>
      {w > 0 && (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!onOpen} onPress={onOpen} style={({ pressed }) => pressed && styles.pressed}>
            <View style={{ height: tall }}>
              <TypePicture format={format} wide={wide} width={w} height={tall} hue={hue} glow={{ x: w - cardAt.right - cardW / 2, y: cardAt.top + (cardW * CARD_RATIO) / 2, r: cardW * 1.45 }} />
            </View>
            {!over && <View style={{ paddingHorizontal: pad }}>
              {lines.map((l) => (
                <Text key={l} fixed accessibilityRole="header" numberOfLines={1} style={[styles.title, { fontSize: size, lineHeight: Math.round(size * 1.06) }]}>{l}</Text>
              ))}
            </View>}
            <View style={[styles.chip, styles.atRight]}>
              <Text variant="small" color={colors.text} numberOfLines={1}>{corner}</Text>
            </View>
            <View style={[styles.chip, styles.atLeft]}>
              {live && <View style={styles.liveDot} />}
              <Text variant="small" color={colors.text} numberOfLines={1}>{[FORMAT_NAMES[format] ?? format, when].filter(Boolean).join(' · ')}</Text>
            </View>
          </Pressable>
          {powerUp && <PowerUp card={powerUp} width={cardW} at={cardAt} />}
          {rival && <PowerUp card={rival} width={cardW} at={{ ...cardAt, right: w - cardAt.right - cardW }} left />}
          <View style={[styles.foot, { paddingHorizontal: pad, paddingBottom: pad }, over && styles.footWon]}>
            <Pressable accessible={false} disabled={!onOpen} onPress={onOpen} style={styles.people}>
              {champion !== null && (
                <>
                  {Avatar ? <Avatar leagueId={leagueId} userId={champion} name={nameOf(champion)} size={WON_FACE} /> : <View style={styles.faceStub} />}
                  <View style={styles.wonWho}>
                    <Text fixed accessibilityRole="header" numberOfLines={1} style={[styles.title, { fontSize: size, lineHeight: overLine }]}>{nameOf(champion)}</Text>
                    <Text variant="small" color={colors.textMuted} numberOfLines={1}>{words}</Text>
                  </View>
                  <Image source={CROWN} style={styles.crownWon} contentFit="contain" />
                </>
              )}
              {cancelled && (
                <View style={styles.flex}>
                  <Text fixed accessibilityRole="header" numberOfLines={1} style={[styles.title, { fontSize: size, lineHeight: overLine }]} color={colors.textMuted}>{words}</Text>
                  <Text variant="small" color={colors.textMuted} numberOfLines={1}>{who}</Text>
                </View>
              )}
              {faces.map((id, i) => (
                <View key={id} style={[styles.face, i > 0 && styles.overlap]}>
                  {Avatar ? <Avatar leagueId={leagueId} userId={id} name={nameOf(id)} size={FACE} /> : <View style={styles.faceStub} />}
                  {id === holder && <View style={styles.crown}><Crown size={14} strokeWidth={iconStroke} color={STEEL} /></View>}
                </View>
              ))}
              {!over && <Text variant="label" color={colors.text} numberOfLines={2} style={[styles.say, faces.length > 0 && styles.beside]}>{who}</Text>}
            </Pressable>
            {action}
          </View>
          {error && <Text variant="small" color={colors.danger} style={[styles.error, { paddingHorizontal: pad }]}>{error}</Text>}
        </>
      )}
    </View>
  );
}

/** The card's one action: white, or quiet with a border. */
export function CardAction({ label, onPress, quiet, busy }: { label: string; onPress: () => void; quiet?: boolean; busy?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: !!busy }} disabled={busy} onPress={onPress}
      style={({ pressed }) => [styles.pill, quiet ? styles.pillQuiet : styles.pillMain, (pressed || busy) && styles.pressed]}>
      <Text variant="label" color={quiet ? colors.text : colors.onAccent}>{label}</Text>
    </Pressable>
  );
}

/** What stands where the action would be when there is nothing to do yet. */
export function CardNote({ children }: { children: string }) {
  return <Text variant="small" color={colors.textMuted}>{children}</Text>;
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
  // A Challenge is the same card: its two players are the headline, and its holder may still have to pick the other title.
  const challenge = t.format === 'challenge';
  const picking = awaitsStake(t);
  const rival = (challenge && deck.data?.find((c) => c.titleId === t.stake?.titleId)) || null;
  const title = headline(t, nameOf);
  const who = picking ? (defending ? 'Pick the title they put up' : `${nameOf(holder)} is picking a title`) : challenge ? 'Winner takes both titles' : holder === null ? 'Nobody holds it' : defending ? 'You defend it' : `${nameOf(holder)} defends it`;
  const inIt = t.entries.length === 0 ? 'Nobody in yet' : `${t.entries.length} in`;
  const when = live ? null : startsIn(t.startsAt ?? t.joinBy);
  // The holder first, so the crown is always among the faces shown; a Challenge's two as its headline names them.
  const faces = t.entries.map((e) => e.userId).sort((a, b) => (Number(b === holder) - Number(a === holder)) * (challenge ? -1 : 1)).slice(0, wide ? 6 : 3);

  return (
    <TournamentCard format={t.format} live={live} when={when} lines={[title]} powerUp={powerUp} rival={rival} faces={faces} holder={holder} who={who} corner={inIt}
      leagueId={leagueId} gameId={gameId} nameOf={nameOf} error={error} onOpen={open}
      label={`${title}, ${FORMAT_NAMES[t.format] ?? t.format}, ${live ? 'live' : (when ?? 'open to join')}, ${who}, ${inIt}. Open the tournament`}
      action={
        picking ? defending && <StakePick tournament={t} leagueId={leagueId} nameOf={nameOf}>{(pick) => <CardAction label="Pick" onPress={pick} />}</StakePick>
          : does === 'ready' ? <CardAction label={step?.verb ?? 'Play'} onPress={open} />
          : does === 'play' ? <CardAction label="Play" onPress={play} />
            : does === 'open' ? <CardAction label="Open" onPress={open} quiet />
              : does === 'wait' ? <CardNote>Waiting</CardNote>
                : canJoin && entriesOpen(t) && !defending ? <CardAction label={joined ? 'Leave' : 'Join'} onPress={() => void toggle()} quiet={joined} busy={busy} />
                  : null
      } />
  );
}

const dayFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const dayAndYear = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** "Won 2h ago", "Won 3d ago"; after a week the day, "28 Dec", with its year once that is over. */
function wonAgo(iso: string): string {
  const h = Math.floor((Date.now() - Date.parse(iso)) / 3_600_000);
  if (h >= 168) {
    const at = new Date(iso);
    return (Date.now() - at.getTime() > 300 * 86_400_000 ? dayAndYear : dayFormat).format(at);
  }
  return h < 1 ? 'Just won' : h < 24 ? `Won ${h}h ago` : `Won ${Math.floor(h / 24)}d ago`;
}

/**
 * A tournament that's over, as its own poster with who won it as the headline: on Events for a few days, and every one
 * of them on Past tournaments. One that was called off keeps its title, and nobody won it.
 */
export function WonTournament({ tournament: t, leagueId, gameId, nameOf, width }: {
  tournament: Tournament;
  leagueId: number;
  gameId: string | undefined;
  nameOf: (id: number | null | undefined) => string;
  width?: number;
}) {
  const router = useRouter();
  const deck = useCards(leagueId);
  // Read out only: the card itself has no details (owner 2027-01-02).
  const by = wonBy(t, nameOf);
  const how = by.startsWith('Beat') ? by : tookIt(t, nameOf);
  // A Challenge's two names don't fit under the champion's.
  const took = t.stake?.title ? 'Both titles' : t.title;
  const cardOf = (id: number | null | undefined) => deck.data?.find((c) => c.titleId === id) ?? null;
  if (t.championUserId == null) {
    return (
      <TournamentCard format={t.format} live={false} lines={[headline(t, nameOf)]} faces={[]} cancelled who="Nobody won it" corner="Cancelled" leagueId={leagueId}
        gameId={gameId} nameOf={nameOf} width={width} label={`${headline(t, nameOf)}, cancelled. Open the tournament`} onOpen={() => router.push(`/tournaments/${t.id}`)} />
    );
  }
  return (
    <TournamentCard format={t.format} live={false} width={width} lines={[took]} powerUp={cardOf(t.titleId)} rival={t.stake ? cardOf(t.stake.titleId) : null} faces={[]}
      champion={t.championUserId} who={how} corner={wonAgo(t.endedAt ?? t.createdAt)} leagueId={leagueId} gameId={gameId} nameOf={nameOf}
      label={`${nameOf(t.championUserId)} is the champion of ${headline(t, nameOf)}. ${how}. Open the tournament`} onOpen={() => router.push(`/tournaments/${t.id}`)} />
  );
}

const styles = StyleSheet.create({
  // Squarer than the app's other cards (owner 2027-01-01: "a bit too rounded").
  card: { borderRadius: radius.control, borderWidth: 1, backgroundColor: STAGE, overflow: 'hidden' },
  pressed: { opacity: 0.8 },
  title: { fontFamily: fonts.display, letterSpacing: 0.5, color: colors.text },
  chip: { position: 'absolute', top: space.md, maxWidth: '68%', height: 26, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderRadius: radius.full, backgroundColor: colors.overlay },
  atLeft: { left: space.md },
  atRight: { right: space.md },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.lg },
  footWon: { paddingTop: space.sm },
  people: { flex: 1, minHeight: space.touch, flexDirection: 'row', alignItems: 'center' },
  face: { borderRadius: radius.full, borderWidth: 2, borderColor: STAGE },
  overlap: { marginLeft: -12 },
  faceStub: { width: FACE, height: FACE, borderRadius: FACE / 2, backgroundColor: colors.surfaceRaised },
  crown: { position: 'absolute', left: 0, right: 0, top: -15, alignItems: 'center' },
  flex: { flex: 1 },
  say: { flex: 1 },
  crownWon: { width: CROWN_W, height: 62 },
  wonWho: { flex: 1, marginHorizontal: space.md },
  beside: { marginLeft: space.sm },
  pill: { minWidth: 84, height: space.touch, paddingHorizontal: space.lg, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  pillMain: { backgroundColor: colors.accent },
  pillQuiet: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  error: { paddingBottom: space.md },
});
