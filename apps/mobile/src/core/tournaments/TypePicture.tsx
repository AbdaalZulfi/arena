import { Image } from 'expo-image';
import { useId, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import type { Card } from '@/src/core/cards/api';
import { CardViewer } from '@/src/core/cards/CardViewer';
import { PowerCardLite } from '@/src/core/cards/PowerCard';
import { colors, space, themeName } from '@/src/theme/tokens';

/**
 * Each type's picture, made in Blender (owner 2027-01-01: "the image should say it all"): one thing, close up on
 * the left, with room on the right for the power card. Twice as wide as tall for tablets and desktops.
 */
type Art = Record<string, { phone: number; wide: number } | undefined>;
const NIGHT: Art = {
  lucky_lives: { phone: require('@/assets/tournaments/lucky_lives.webp') as number, wide: require('@/assets/tournaments/lucky_lives-wide.webp') as number },
  climb: { phone: require('@/assets/tournaments/climb.webp') as number, wide: require('@/assets/tournaments/climb-wide.webp') as number },
  round_robin: { phone: require('@/assets/tournaments/round_robin.webp') as number, wide: require('@/assets/tournaments/round_robin-wide.webp') as number },
  double_elim: { phone: require('@/assets/tournaments/double_elim.webp') as number, wide: require('@/assets/tournaments/double_elim-wide.webp') as number },
  king_of_the_hill: { phone: require('@/assets/tournaments/king_of_the_hill.webp') as number, wide: require('@/assets/tournaments/king_of_the_hill-wide.webp') as number },
  bounty: { phone: require('@/assets/tournaments/bounty.webp') as number, wide: require('@/assets/tournaments/bounty-wide.webp') as number },
  challenge: { phone: require('@/assets/tournaments/challenge.webp') as number, wide: require('@/assets/tournaments/challenge-wide.webp') as number },
};
/** The same scenes in daylight, for the light theme (owner 2027-01-02: the dark ones there looked "very ugly"). */
const DAY: Art = {
  lucky_lives: { phone: require('@/assets/tournaments/lucky_lives-day.webp') as number, wide: require('@/assets/tournaments/lucky_lives-wide-day.webp') as number },
  climb: { phone: require('@/assets/tournaments/climb-day.webp') as number, wide: require('@/assets/tournaments/climb-wide-day.webp') as number },
  round_robin: { phone: require('@/assets/tournaments/round_robin-day.webp') as number, wide: require('@/assets/tournaments/round_robin-wide-day.webp') as number },
  double_elim: { phone: require('@/assets/tournaments/double_elim-day.webp') as number, wide: require('@/assets/tournaments/double_elim-wide-day.webp') as number },
  king_of_the_hill: { phone: require('@/assets/tournaments/king_of_the_hill-day.webp') as number, wide: require('@/assets/tournaments/king_of_the_hill-wide-day.webp') as number },
  bounty: { phone: require('@/assets/tournaments/bounty-day.webp') as number, wide: require('@/assets/tournaments/bounty-wide-day.webp') as number },
  challenge: { phone: require('@/assets/tournaments/challenge-day.webp') as number, wide: require('@/assets/tournaments/challenge-wide-day.webp') as number },
};
const day = themeName === 'light';
export const ART = day ? DAY : NIGHT;
/** The phone pictures' height over their width. */
export const PHONE_RATIO = 780 / 1080;
/** What the pictures melt into: the card by day, a stage by night. */
export const STAGE = day ? colors.surface : '#0E1524';
/** The holder's crown, and the light behind a card with no colour of its own: steel, never gold. */
export const STEEL = day ? '#4B5563' : '#E5E7EB';

/** A type's picture, melting into the card under it, with the power-up's colour (`hue`) glowing behind its card. */
export function TypePicture({ format, width: w, height, wide, hue, glow }: {
  format: string;
  width: number;
  height: number;
  wide?: boolean;
  hue?: string;
  glow: { x: number; y: number; r: number };
}) {
  // Gradient ids are page-wide on the web.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const art = ART[format];
  return (
    <>
      {art && <Image source={wide ? art.wide : art.phone} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ left: '50%', top: '35%' }} />}
      <Svg style={StyleSheet.absoluteFill} width={w} height={height + 1} pointerEvents="none">
        <Defs>
          <LinearGradient id={`f${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.64" stopColor={STAGE} stopOpacity={0} />
            <Stop offset="0.98" stopColor={STAGE} stopOpacity={1} />
          </LinearGradient>
          {hue && (
            <RadialGradient id={`g${uid}`} gradientUnits="userSpaceOnUse" cx={glow.x} cy={glow.y} r={glow.r}>
              <Stop offset="0" stopColor={hue} stopOpacity={0.42} />
              <Stop offset="1" stopColor={hue} stopOpacity={0} />
            </RadialGradient>
          )}
        </Defs>
        {hue && <Rect width={w} height={height} fill={`url(#g${uid})`} />}
        <Rect width={w} height={height + 1} fill={`url(#f${uid})`} />
      </Svg>
    </>
  );
}

/** The real power card standing beside the picture, tilted (the other way on the left); a tap opens it big. */
export function PowerUp({ card, width, at, left }: { card: Card; width: number; at: { right: number; top: number }; left?: boolean }) {
  const [reading, setReading] = useState<boolean>(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Power-up: ${card.name}. Read the card`} onPress={() => setReading(true)} hitSlop={space.sm}
        style={({ pressed }) => [styles.power, at, left && styles.leans, pressed && styles.pressed]}>
        <PowerCardLite card={card} width={width} />
      </Pressable>
      <CardViewer card={reading ? card : null} onClose={() => setReading(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  power: { position: 'absolute', transform: [{ rotate: '5deg' }], boxShadow: day ? '0 10px 18px rgba(30, 50, 90, 0.35)' : '0 10px 18px rgba(0, 0, 0, 0.5)' },
  leans: { transform: [{ rotate: '-5deg' }] },
  pressed: { opacity: 0.8 },
});
