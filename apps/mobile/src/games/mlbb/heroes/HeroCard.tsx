import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { CARD_CORNER, CARD_RATIO, CARD_WIDTH, mixed } from '@/src/core/cards/PowerCard';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { DEFAULT_FACE, FACES } from '@/src/games/mlbb/heroes/faceSpots';
import { initials } from '@/src/games/mlbb/heroes/HeroTile';
import { useArt } from '@/src/games/mlbb/heroes/useArt';
import { usePortrait } from '@/src/games/mlbb/heroes/usePortrait';
import { fonts } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];

const W = CARD_WIDTH;
const H = CARD_WIDTH * CARD_RATIO;
const FRAME = 5;
const INK = '#0B1120';
/** Where every face's middle goes on the 220 × 350 card, and how tall it is there. */
const FACE = { x: W / 2, y: 94, tall: 56 };
/** The painting's widest: closer than this and its 500 px show. */
const WIDEST = 470;

/**
 * Where the painting lies on the card: always over the whole of it, so nothing has to be made up beyond its
 * edges. A face near the painting's top comes a little closer rather than sit at the card's edge.
 */
function place(name: string): { side: number; left: number; top: number } {
  const [x, y, tall] = FACES[name] ?? DEFAULT_FACE;
  const fit = Math.min(Math.max(FACE.tall / tall, H), WIDEST);
  const side = Math.max(fit, Math.min(FACE.y / y, fit * 1.18));
  return {
    side,
    left: Math.min(0, Math.max(W - side, FACE.x - x * side)),
    top: Math.min(0, Math.max(H - side, FACE.y - y * side)),
  };
}

/**
 * A hero as a card (PLAN.md 8.2; owner 2027-01-01): the painting to the card's edges in a frame of the hero's
 * role colour, and the name, modest, at the bottom left. One design at every size: no slant, no role word and no
 * description (those are the power cards', which have a rule to explain). Hidden from screen readers:
 * whoever shows it says the name.
 */
export const HeroCard = memo(function HeroCard({ hero, roleColor, width }: { hero: Hero; roleColor?: string | null; width: number }) {
  const art = useArt(hero);
  const portrait = usePortrait(!hero.hasArt && hero.hasPortrait ? hero.id : null);
  const s = width / W;
  const fill = roleFill(hero.primaryRole, roleColor);
  const at = place(hero.name);
  const height = width * CARD_RATIO;
  // One drawing for all cards of a role: the same colours under the same names.
  const uid = `hc${fill.replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={[styles.card, { width, height, borderRadius: CARD_CORNER * s, backgroundColor: mixed(fill, INK, 0.72) }]}>
      {art ? (
        <Image source={{ uri: art }} style={{ position: 'absolute', left: at.left * s, top: at.top * s, width: at.side * s, height: at.side * s }} contentFit="fill" transition={120} />
      ) : portrait ? (
        <Image source={portrait} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : !hero.hasArt ? (
        <View style={styles.middle}>
          <Text fixed style={{ fontFamily: fonts.display, fontSize: 84 * s, lineHeight: 92 * s }} color="#F9FAFB">{initials(hero.name)}</Text>
        </View>
      ) : null}
      <Svg width={width} height={height} viewBox={`0 0 ${W} ${H}`} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`${uid}f`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={INK} stopOpacity={0} />
            <Stop offset="0.6" stopColor={INK} stopOpacity={0.62} />
            <Stop offset="1" stopColor={INK} stopOpacity={0.94} />
          </LinearGradient>
          <LinearGradient id={`${uid}e`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={mixed(fill, '#FFFFFF', 0.72)} />
            <Stop offset="0.38" stopColor={fill} />
            <Stop offset="1" stopColor={mixed(fill, INK, 0.62)} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={H - 84} width={W} height={84} fill={`url(#${uid}f)`} />
        <Path fillRule="evenodd" d={`M0 0H${W}V${H}H0ZM${FRAME} ${FRAME}V${H - FRAME}H${W - FRAME}V${FRAME}Z`} fill={`url(#${uid}e)`} />
      </Svg>
      <Text fixed numberOfLines={1} style={[styles.name, { left: 14 * s, right: 10 * s, bottom: 11 * s, fontSize: 31 * s, lineHeight: 34 * s, letterSpacing: 0.7 * s }]}>
        {hero.name}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  name: { position: 'absolute', fontFamily: fonts.display, color: '#F9FAFB' },
});
