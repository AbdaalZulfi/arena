import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Crown } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutUp, useReducedMotion } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { apiMessage } from '@/src/core/apiError';
import { useCards } from '@/src/core/cards/api';
import { CARD_RATIO, CardBack, KIND_COLOURS } from '@/src/core/cards/PowerCard';
import { useApi } from '@/src/core/session/SessionProvider';
import type { NextTournament } from '@/src/core/tournaments/api';
import { CardAction, fitted } from '@/src/core/tournaments/TournamentCard';
import { PowerUp, STAGE } from '@/src/core/tournaments/TypePicture';
import { gameModules } from '@/src/games/registry';
import { fonts, iconStroke, palettes, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

// Under the tournament's poster, so smaller than it: the power card stands beside the words.
const dark = palettes.dark;
const STEEL = '#E5E7EB';
const CARD = 66, TOP = 124, CLOCK = 36;
const CARD_AT = { right: space.lg + 4, top: Math.round((TOP - CARD * CARD_RATIO) / 2) };

const pad = (n: number) => String(n).padStart(2, '0');

/** Hours, minutes and seconds to go; null once it's due. */
function left(at: string, now: number): [string, string, string] | null {
  const ms = Date.parse(at) - now;
  if (!(ms > 0)) return null;
  const s = Math.floor(ms / 1000);
  return [pad(Math.floor(s / 3600)), pad(Math.floor(s / 60) % 60), pad(s % 60)];
}

/**
 * What comes next while no tournament is on (owner 2026-12-18: "give me the countdown"). A title fight is
 * already a fight: the title coming back, its power-up and who defends it. A new title is a card face down.
 * Under it the clock to its start, and the admin's Announce now (owner 2026-12-30).
 */
export function NextCountdown({ next, leagueId, gameId, nameOf, myId, isAdmin }: {
  next: NextTournament;
  leagueId: number;
  gameId: string | undefined;
  nameOf: (id: number | null | undefined) => string;
  myId: number | null;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const deck = useCards(leagueId);
  const [w, setW] = useState<number>(0);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const announceNow = async () => {
    setBusy(true);
    setError(null);
    const { data, error: e, response } = await api.POST('/v1/leagues/{leagueId}/tournaments/next', { params: { path: { leagueId } } });
    setBusy(false);
    if (!response.ok || !data) return setError(apiMessage(e, "Couldn't announce it."));
    await queryClient.invalidateQueries({ queryKey: ['tournaments', leagueId] });
    toast.show({ message: `You're playing for ${data.title}.` });
    router.push(`/tournaments/${data.id}`);
  };
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const clock = next.at ? left(next.at, now) : null;
  const fight = next.kind === 'fight';
  const Avatar = gameId ? gameModules[gameId]?.ProfileAvatar : undefined;
  const title = (fight && next.title) || (fight ? 'A held title' : 'New title');
  const powerUp = (fight && deck.data?.find((c) => c.titleId === next.titleId)) || null;
  const hue = powerUp ? KIND_COLOURS[powerUp.kind]?.mid : undefined;
  const holder = fight ? (next.defenderUserId ?? null) : null;
  const who = !fight ? 'What you play for is a surprise' : holder === null ? 'A held title comes back' : holder === myId ? 'You defend it' : `${nameOf(holder)} defends it`;
  const size = useMemo(() => fitted([title], w - space.lg * 3 - CARD, 40), [title, w]);
  return (
    <View style={[styles.card, { borderColor: hue ? `${hue}80` : dark.border }]} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width) - 2)}>
      {w > 0 && (
        <>
          <Svg style={StyleSheet.absoluteFill} width={w} height={TOP} pointerEvents="none">
            <Defs>
              <RadialGradient id="nextGlow" gradientUnits="userSpaceOnUse" cx={w - space.lg - CARD / 2} cy={TOP / 2} r={130}>
                <Stop offset="0" stopColor={hue ?? STEEL} stopOpacity={hue ? 0.42 : 0.16} />
                <Stop offset="1" stopColor={hue ?? STEEL} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width={w} height={TOP} fill="url(#nextGlow)" />
          </Svg>
          <View style={styles.top}>
            <View style={styles.what} accessible accessibilityLabel={`Next, ${fight ? 'a title fight for ' : ''}${title}. ${who}`}>
              <Text variant="small" color={dark.textMuted}>{fight ? 'Next: title fight' : 'Next'}</Text>
              <Text fixed numberOfLines={1} style={[styles.title, { fontSize: size, lineHeight: Math.round(size * 1.08) }]}>{title}</Text>
              <View style={styles.who}>
                {holder !== null && Avatar && (
                  <View>
                    <Avatar leagueId={leagueId} userId={holder} name={nameOf(holder)} size={28} />
                    <View style={styles.crown}><Crown size={14} strokeWidth={iconStroke} color={STEEL} /></View>
                  </View>
                )}
                <Text variant="label" color={dark.text} numberOfLines={2} style={styles.flex}>{who}</Text>
              </View>
            </View>
            {powerUp ? <PowerUp card={powerUp} width={CARD} at={CARD_AT} /> : <View style={[styles.back, CARD_AT]}><CardBack width={CARD} /></View>}
          </View>
          <View style={styles.foot}>
            <View style={styles.flex} accessible accessibilityLabel={clock ? `Starts in ${Number(clock[0])} hours, ${Number(clock[1])} minutes` : 'Starting any moment now'}>
              {clock && <Text style={styles.tiny}>Starts in</Text>}
              {clock ? (
                <View style={styles.clock}>
                  {(['h', 'm', 's'] as const).map((unit, i) => (
                    <View key={unit} style={styles.unit}>
                      <Digits value={clock[i]!} size={CLOCK} />
                      <Text fixed style={styles.letter}>{unit}</Text>
                    </View>
                  ))}
                </View>
              ) : <Text fixed style={styles.due}>Any moment now</Text>}
            </View>
            {isAdmin && <CardAction label="Announce now" quiet busy={busy} onPress={() => void announceNow()} />}
          </View>
          {error && <Text variant="small" color={dark.danger} style={styles.error}>{error}</Text>}
        </>
      )}
    </View>
  );
}

/** Two digits; a new value drops in as the old one leaves (still with Reduce Motion). */
function Digits({ value, size }: { value: string; size: number }) {
  const still = useReducedMotion();
  return (
    <View style={[styles.digits, { height: size, width: size * 0.84 }]}>
      <Animated.View key={value} entering={still ? undefined : FadeInDown.duration(260)} exiting={still ? undefined : FadeOutUp.duration(200)}
        style={StyleSheet.absoluteFill}>
        <Text fixed style={[styles.digit, { fontSize: size, lineHeight: size }]}>{value}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Dark in both themes, like the tournament's own card above it.
  card: { borderRadius: radius.control, borderWidth: 1, backgroundColor: STAGE, overflow: 'hidden' },
  top: { height: TOP, justifyContent: 'center', paddingLeft: space.lg, paddingRight: space.lg * 2 + CARD },
  what: { gap: space.xs },
  title: { fontFamily: fonts.display, letterSpacing: 0.5, color: dark.text },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 36, paddingTop: 2 },
  crown: { position: 'absolute', left: 0, right: 0, top: -12, alignItems: 'center' },
  back: { position: 'absolute', transform: [{ rotate: '5deg' }] },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm, minHeight: 56, borderTopWidth: 1, borderTopColor: dark.border },
  clock: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  unit: { flexDirection: 'row', alignItems: 'center' },
  letter: { fontFamily: fonts.display, fontSize: 18, lineHeight: CLOCK, top: 6, color: dark.textMuted },
  digits: { overflow: 'hidden' },
  digit: { fontFamily: fonts.display, color: dark.text, textAlign: 'center', fontVariant: ['tabular-nums'] },
  tiny: { fontSize: 11, lineHeight: 14, color: dark.textMuted },
  due: { fontFamily: fonts.display, fontSize: 26, lineHeight: CLOCK, color: dark.text },
  error: { paddingHorizontal: space.lg, paddingBottom: space.md },
  flex: { flex: 1 },
});
