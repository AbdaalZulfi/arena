import { standings, type GameNight, type PlayerLine, type StatsMatch, ordinal } from '@arena/shared';
import { memo, useEffect, useId, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { colors, fonts, radius, space, themeName } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const day = themeName === 'light';
const COINS = {
  gold: [require('@/assets/stats/coin-gold.webp') as number, require('@/assets/stats/coin-gold-ten.webp') as number],
  steel: [require('@/assets/stats/coin-steel.webp') as number, require('@/assets/stats/coin-steel-ten.webp') as number],
} as const;
/**
 * Behind the towers there is no picture, only the page (owner 2027-01-02: "right now it clearly looks like an
 * image"): soft light and sparkles, see-through and without an edge, each in the theme's own tone.
 */
const LIGHT = require('@/assets/stats/light.webp') as number;
const SPARKLES = require('@/assets/stats/sparkles.webp') as number;
const LIGHT_TONE = day ? '#AFC3E8' : '#8FB0EE';
const SPARKLE_TONE = day ? '#7F97C6' : '#DCE7FF';

/** A coin picture's height over its width, and how much of the width one coin's edge is tall. */
const COIN_RATIO = 132 / 320;
const COIN_STEP = 1 / 15;
/** The towers' room on a phone. The light is twice as wide, so a big screen sees more of it at the same size. */
const ROOM_W = 390;
const ROOM_H = 440;
const LIGHT_W = 780;
/** From the room's bottom to where the towers stand. */
const FLOOR = 36;
/** As tall as a tower gets: a longer season packs its coins tighter. */
const TALLEST = 232;
/** Coins drop ten at a time, so a tall tower is a handful of moving parts. */
const DROP = 10;

type Metal = keyof typeof COINS;

/**
 * Some of a pile's coins, from `from` up. Every tenth has a smooth edge, so a tower can be counted by eye; each
 * sits a hair off the one under it.
 */
const Coins = memo(function Coins({ from, count, metal, width, step }: { from: number; count: number; metal: Metal; width: number; step: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, k) => {
        const i = from + k;
        return (
          <Image
            key={i}
            source={COINS[metal][i % 10 === 9 ? 1 : 0]}
            fadeDuration={0}
            style={[styles.coin, { width, height: width * COIN_RATIO, bottom: i * step, left: (((i * 37) % 5) - 2) * (width / 170) }]}
          />
        );
      })}
    </>
  );
});

/** A still pile of coins, one per win. */
export function Pile({ count, metal, width, step = width * COIN_STEP }: { count: number; metal: Metal; width: number; step?: number }) {
  return (
    <View style={{ width, height: pileHeight(count, width, step) }} pointerEvents="none">
      <Coins from={0} count={count} metal={metal} width={width} step={step} />
    </View>
  );
}

export const pileHeight = (count: number, width: number, step = width * COIN_STEP) => (count === 0 ? 0 : (count - 1) * step + width * COIN_RATIO);

/** One part of a tower coming down onto the part under it: `at` is its turn, 0 first. */
function Falling({ t, at, children, style }: { t: SharedValue<number>; at: number; children: React.ReactNode; style?: object }) {
  const fall = useAnimatedStyle(() => {
    const p = interpolate(t.value, [at, at + 1.6], [0, 1], 'clamp');
    return { opacity: Math.min(1, p * 3), transform: [{ translateY: -46 * (1 - p) * (1 - p) }] };
  });
  return <Animated.View style={[StyleSheet.absoluteFill, style, fall]}>{children}</Animated.View>;
}

/** A player's tower with their face on top of it. */
function Tower({ count, metal, width, step, face, children }: { count: number; metal: Metal; width: number; step: number; face: number; children: React.ReactNode }) {
  const calm = useReducedMotion();
  const parts = Math.ceil(count / DROP);
  const end = parts + 1.6;
  const t = useSharedValue<number>(calm ? end : 0);
  useEffect(() => {
    t.value = calm ? end : withTiming(end, { duration: 260 + parts * 110, easing: Easing.linear });
  }, [calm, end, parts, t]);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const top = count === 0 ? 0 : (count - 1) * step + width * 0.2;
  return (
    <>
      {count > 0 && (
        <Svg style={styles.shadow} width={width * 1.5} height={width * 0.5} pointerEvents="none">
          <Defs>
            <RadialGradient id={`s${uid}`} cx="0.5" cy="0.5" r="0.5">
              <Stop offset="0.5" stopColor={day ? '#1B2C55' : '#000000'} stopOpacity={day ? 0.42 : 0.6} />
              <Stop offset="1" stopColor={day ? '#1B2C55' : '#000000'} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={width * 0.75} cy={width * 0.25} rx={width * 0.74} ry={width * 0.25} fill={`url(#s${uid})`} />
        </Svg>
      )}
      <View style={{ width, height: '100%' }} pointerEvents="none">
        {Array.from({ length: parts }, (_, p) => (
          <Falling key={p} t={t} at={p}>
            <Coins from={p * DROP} count={Math.min(DROP, count - p * DROP)} metal={metal} width={width} step={step} />
          </Falling>
        ))}
        <Falling t={t} at={parts}>
          <View style={[styles.face, { bottom: top, left: (width - face) / 2 }]}>{children}</View>
        </Falling>
      </View>
    </>
  );
}

const nightFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const winsWord = (n: number) => `${n} ${n === 1 ? 'win' : 'wins'}`;

interface Props {
  /** The season's standings, first to last. */
  rows: PlayerLine[];
  /** The season's nights, latest first. */
  nights: GameNight<StatsMatch>[];
  seasonName: string;
  /** The season's stored champion, when it has ended. */
  champion: number | null;
  nameOf: (id: number) => string;
  onOpen?: (userId: number) => void;
  /** How far past the page's padding the towers reach on each side (phones: to the window's edges). */
  bleed: number;
}

/**
 * The top of Stats (PLAN.md 8.4; owner 2027-01-02: "let's focus all of our dedication and brain on coin
 * concept"): every win is a coin, and a player's coins stand as a tower with their face on top. The
 * leader's are gold, everyone else's steel: amber stays the winner's. Under it, a night can be picked, and the
 * towers become that night's. Wins only, as ever on Stats. Tap a tower for that player.
 */
export function Towers({ rows, nights, seasonName, champion, nameOf, onOpen, bleed }: Props) {
  const [w, setW] = useState<number>(0);
  const [picked, setPicked] = useState<string | null>(null);
  const night = nights.find((n) => n.key === picked) ?? null;

  // The leader in the middle, then left, right, left. A player keeps their place when a night is picked.
  const placed = useMemo(() => {
    const out: PlayerLine[] = [];
    rows.filter((r) => r.played > 0).forEach((r, i) => (i % 2 === 1 ? out.unshift(r) : out.push(r)));
    return out;
  }, [rows]);
  const lines = useMemo(() => (night ? standings(night.matches, placed.map((r) => r.userId)) : rows.filter((r) => r.played > 0)), [night, placed, rows]);
  const [first, second] = lines;
  if (!first) return null;

  const winsOf = (id: number) => lines.find((l) => l.userId === id)?.wins ?? 0;
  const ahead = first.wins - (second?.wins ?? 0);
  // Level on wins: nobody's tower is gold, unless the season is over and has its champion.
  const gold = !night && champion !== null ? champion : ahead > 0 ? first.userId : null;
  const name = nameOf(first.userId);
  const title = night
    ? night.matches.length === 1
      ? `${name} won the only game`
      : ahead > 0
        ? `${name} won ${first.wins} of ${night.matches.length}`
        : `Level on ${winsWord(first.wins)}`
    : champion !== null
      ? `${nameOf(champion)} won ${seasonName}`
      : ahead > 0
        ? `${name} leads by ${ahead}`
        : `Level on ${winsWord(first.wins)}`;

  const wide = w > 480;
  const scale = wide ? Math.max(1, w / LIGHT_W) : w / ROOM_W;
  const height = Math.round(ROOM_H * scale);
  const gap = Math.min(98, 300 / placed.length) * scale;
  // A single night has few coins: they're a little bigger.
  const coin = Math.min(night ? 96 : 84, (gap / scale) * (night ? 0.98 : 0.86)) * scale;
  const step = Math.min(coin * COIN_STEP, (TALLEST * scale) / first.wins);
  const face = Math.round(Math.min(58 * scale, gap - 12));
  const chips = [{ key: null as string | null, label: 'Season' }, ...nights.map((n) => ({ key: n.key as string | null, label: nightFormat.format(nightDate(n.key)) }))];

  return (
    <View>
      <View style={{ marginHorizontal: -bleed }} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
        {w > 0 && (
          <>
            <View style={{ height, overflow: 'hidden' }}>
              {[
                { source: LIGHT, tone: LIGHT_TONE },
                { source: SPARKLES, tone: SPARKLE_TONE },
              ].map((x) => (
                <Image key={x.tone} source={x.source} fadeDuration={0} tintColor={x.tone} style={{ position: 'absolute', width: LIGHT_W * scale, height, left: (w - LIGHT_W * scale) / 2 }} />
              ))}
              <Text fixed accessibilityRole="header" style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
                {title}
              </Text>
              {placed.map((r, i) => {
                const wins = winsOf(r.userId);
                const who = nameOf(r.userId);
                const place = lines.findIndex((l) => l.userId === r.userId) + 1;
                return (
                  <Pressable
                    // A new night is a new tower: its coins drop again.
                    key={`${picked ?? 'season'}-${r.userId}`}
                    accessibilityRole={onOpen ? 'button' : undefined}
                    accessibilityLabel={`${ordinal(place)}, ${who}${champion === r.userId ? ', champion' : ''}, ${winsWord(wins)}.${onOpen ? ` Open ${who}'s stats` : ''}`}
                    onPress={onOpen ? () => onOpen(r.userId) : undefined}
                    style={({ pressed }) => [styles.tower, { width: gap, left: w / 2 + (i - (placed.length - 1) / 2) * gap - gap / 2, bottom: FLOOR * scale, top: 64 }, pressed && onOpen && styles.pressed]}>
                    <Tower count={wins} metal={gold === r.userId ? 'gold' : 'steel'} width={coin} step={step} face={face}>
                      <PlayerFace userId={r.userId} name={who} size={face} />
                    </Tower>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.tags} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {placed.map((r) => (
                <View key={r.userId} style={{ width: gap, alignItems: 'center' }}>
                  <Text fixed style={styles.wins} color={gold === r.userId ? colors.winner : colors.text}>
                    {winsOf(r.userId)}
                  </Text>
                  <Text style={styles.name} numberOfLines={1}>
                    {nameOf(r.userId)}
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}
      </View>
      {nights.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -bleed, marginTop: space.section }} contentContainerStyle={[styles.chips, { paddingHorizontal: bleed }]}>
          {chips.map((c) => {
            const on = (night?.key ?? null) === c.key;
            return (
              <Pressable key={c.key ?? 'season'} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setPicked(c.key)} style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}>
                <Text variant="label" style={styles.bold} color={on ? colors.onAccent : colors.textMuted}>
                  {c.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const two = (n: number) => String(n).padStart(2, '0');
/** The night a match belongs to, as its date: a night runs until six in the morning, on this phone's clock. */
export function nightOf(playedAt: string): string {
  const d = new Date(Date.parse(playedAt) - 6 * 3_600_000);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
function nightDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

const styles = StyleSheet.create({
  title: { position: 'absolute', left: space.edge, right: space.edge, top: 18, textAlign: 'center', fontFamily: fonts.display, fontSize: 32, lineHeight: 36, letterSpacing: 0.5, color: colors.text },
  tower: { position: 'absolute', alignItems: 'center' },
  coin: { position: 'absolute' },
  shadow: { position: 'absolute', bottom: -10 },
  face: { position: 'absolute' },
  tags: { flexDirection: 'row', justifyContent: 'center' },
  wins: { fontFamily: fonts.display, fontSize: 46, lineHeight: 46, paddingTop: 5 },
  name: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  chips: { gap: space.sm },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  pressed: { opacity: 0.8 },
  bold: { fontFamily: fonts.bold },
});
