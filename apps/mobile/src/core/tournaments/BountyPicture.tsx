import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { BOUNTY, type Bounty } from '@/src/core/tournaments/api';
import type { PictureProps } from '@/src/core/tournaments/Step';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const SHEET = require('@/assets/tournaments/bounty-sheet.webp') as number;
const COIN = require('@/assets/stats/coin-gold.webp') as number;
const COIN_RATIO = 132 / 320;
/** The ink on the paper, in both themes: the paper is the same by day and by night. */
const INK = '#2E1B12';
/** The sheet's height over its width. */
const SHEET_RATIO = 580 / 440;
const MAX = 420;
/** Each poster's tilt, so they look pinned by hand. */
const TILT = [-1.5, 1.5, -1, 2, -1.5, 1];
/** The most wanted player's poster, against the other ones. */
const BIG = 1.16;

/** The name as big as the paper takes: a long one is set smaller instead of being cut. */
const nameSize = (name: string, w: number): number => Math.round(Math.min(w * 0.22, (w * 0.76) / (Math.max(1, name.length) * 0.42)));

/**
 * Bounty: everyone on their own wanted poster with the gold you get for beating them right now, and under it the
 * gold they have collected as a pile of coins, one for every 100. Two across, with the most wanted on top when the
 * number of players is odd. The games themselves are on Rounds (owner 2027-01-02).
 */
export function BountyPicture({ tournament: t, bounty, leagueId, nameOf, face: Face, width }: PictureProps & { bounty: Bounty }) {
  const W = Math.min(width, MAX);
  const price = (id: number) => bounty.prices.get(id) ?? BOUNTY;
  const gold = (id: number) => bounty.gold.get(id) ?? 0;
  const champion = t.championUserId;
  // Nothing left to collect once the rounds are over: the decider is for the title.
  const paying = champion == null && !t.series.some((s) => s.stage === 'decider');
  const ids = t.entries.map((e) => e.userId);
  const top = Math.max(...ids.map(price));
  const tops = ids.filter((id) => price(id) === top);
  const first = champion ?? (paying && tops.length === 1 ? tops[0] : undefined);
  const order = [...ids].sort((a, b) => Number(b === first) - Number(a === first) || gold(b) - gold(a) || price(b) - price(a));
  const richest = Math.max(...ids.map(gold));
  const ahead = champion ?? (richest > 0 && ids.filter((id) => gold(id) === richest).length === 1 ? ids.find((id) => gold(id) === richest) : undefined);
  const alone = order.length % 2 === 1;
  const half = Math.floor((W - space.lg) / 2);
  const rows = [...(alone ? [[order[0]!]] : []), ...pairs(alone ? order.slice(1) : order)];

  const poster = (id: number, tilt: number, w: number, tallest: number) => {
    const h = Math.round(w * SHEET_RATIO);
    const leads = id === ahead;
    const coin = Math.round(half * 0.36);
    const step = Math.min(coin * 0.13, 64 / Math.max(1, richest / BOUNTY));
    const pile = Math.ceil(Math.max(0, tallest / BOUNTY - 1) * step + coin * COIN_RATIO);
    return (
      <View key={id} style={[styles.player, { width: w }]} accessible accessibilityLabel={`${nameOf(id)}, ${paying ? `reward ${price(id)} gold, ` : ''}${gold(id)} gold collected`}>
        {id === champion && <Text fixed style={styles.crown} color={colors.winner}>♛</Text>}
        <View style={{ width: w, height: h, transform: [{ rotate: `${tilt}deg` }] }}>
          <Image source={SHEET} style={StyleSheet.absoluteFill} contentFit="fill" />
          <View style={[styles.middle, { top: h * (paying ? 0.335 : 0.35) }]}>
            {Face && <View style={styles.ring}><Face leagueId={leagueId} userId={id} name={nameOf(id)} size={Math.round(w * (paying ? 0.33 : 0.42))} /></View>}
          </View>
          <Text fixed style={[styles.name, { top: h * (paying ? 0.612 : 0.72), fontSize: nameSize(nameOf(id), w), lineHeight: Math.round(w * 0.24) }]} numberOfLines={1}>{nameOf(id)}</Text>
          {paying && (
            <View style={[styles.reward, { top: h * 0.79, height: h * 0.13, gap: w * 0.035 }]}>
              <Text fixed style={[styles.ink, { fontSize: Math.round(w * 0.1), lineHeight: Math.round(w * 0.16), letterSpacing: 0.6 }]}>Reward</Text>
              <Image source={COIN} style={{ width: w * 0.15, height: w * 0.15 * COIN_RATIO }} />
              <Text fixed style={[styles.ink, { fontSize: Math.round(w * 0.16), lineHeight: Math.round(w * 0.18) }]}>{price(id)}</Text>
            </View>
          )}
        </View>
        <View style={[styles.pile, { height: pile, width: coin }]}>
          {Array.from({ length: gold(id) / BOUNTY }, (_, c) => (
            <Image key={c} source={COIN} style={{ position: 'absolute', bottom: c * step, left: ((c * 7) % 3) - 1, width: coin, height: coin * COIN_RATIO }} />
          ))}
        </View>
        <Text fixed style={styles.gold} color={leads ? colors.winner : colors.text}>{gold(id)}</Text>
        <Text variant="small" muted>gold collected</Text>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      {rows.map((row, r) => (
        <View key={row[0]} style={styles.row}>
          {row.map((id, i) => poster(id, TILT[(r * 2 + i) % TILT.length]!, alone && r === 0 && id === first ? Math.round(half * BIG) : half, Math.max(...row.map(gold))))}
        </View>
      ))}
    </View>
  );
}

const pairs = (ids: number[]): number[][] => ids.flatMap((id, i) => (i % 2 === 0 ? [ids.slice(i, i + 2)] : []));

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: space.section },
  row: { flexDirection: 'row', justifyContent: 'center', gap: space.lg },
  player: { alignItems: 'center' },
  crown: { fontSize: 34, lineHeight: 40, marginBottom: space.xs },
  middle: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  ring: { borderRadius: radius.full, borderWidth: 2, borderColor: INK },
  ink: { fontFamily: fonts.display, color: INK },
  name: { position: 'absolute', left: '9%', right: '9%', textAlign: 'center', fontFamily: fonts.display, color: INK },
  reward: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  pile: { marginTop: space.md },
  gold: { marginTop: 6, fontFamily: fonts.display, fontSize: 32, lineHeight: 34 },
});
