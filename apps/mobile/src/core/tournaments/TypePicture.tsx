import { Image } from 'expo-image';
import { useId, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import type { Card } from '@/src/core/cards/api';
import { CardViewer } from '@/src/core/cards/CardViewer';
import { PowerCardLite } from '@/src/core/cards/PowerCard';
import { space } from '@/src/theme/tokens';

/**
 * Each type's picture, made in Blender (owner 2027-01-01: "the image should say it all"): one thing, close up on
 * the left, with room on the right for the power card. Twice as wide as tall for tablets and desktops.
 */
export const ART: Record<string, { phone: number; wide: number } | undefined> = {
  lucky_lives: { phone: require('@/assets/tournaments/lucky_lives.webp') as number, wide: require('@/assets/tournaments/lucky_lives-wide.webp') as number },
  climb: { phone: require('@/assets/tournaments/climb.webp') as number, wide: require('@/assets/tournaments/climb-wide.webp') as number },
  round_robin: { phone: require('@/assets/tournaments/round_robin.webp') as number, wide: require('@/assets/tournaments/round_robin-wide.webp') as number },
  double_elim: { phone: require('@/assets/tournaments/double_elim.webp') as number, wide: require('@/assets/tournaments/double_elim-wide.webp') as number },
  king_of_the_hill: { phone: require('@/assets/tournaments/king_of_the_hill.webp') as number, wide: require('@/assets/tournaments/king_of_the_hill-wide.webp') as number },
  challenge: { phone: require('@/assets/tournaments/challenge.webp') as number, wide: require('@/assets/tournaments/challenge-wide.webp') as number },
};
/** The phone pictures' height over their width. */
export const PHONE_RATIO = 780 / 1080;
/** What the pictures stand on: dark in both themes, they are lit in the dark. */
export const STAGE = '#0E1524';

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

/** The real power card standing beside the picture, tilted; a tap opens it big. */
export function PowerUp({ card, width, at }: { card: Card; width: number; at: { right: number; top: number } }) {
  const [reading, setReading] = useState<boolean>(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Power-up: ${card.name}. Read the card`} onPress={() => setReading(true)} hitSlop={space.sm}
        style={({ pressed }) => [styles.power, at, pressed && styles.pressed]}>
        <PowerCardLite card={card} width={width} />
      </Pressable>
      <CardViewer card={reading ? card : null} onClose={() => setReading(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  power: { position: 'absolute', transform: [{ rotate: '5deg' }], boxShadow: '0 10px 18px rgba(0, 0, 0, 0.5)' },
  pressed: { opacity: 0.8 },
});
