import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInUp, ZoomIn } from 'react-native-reanimated';

import { PowerCardLite } from '@/src/core/cards/PowerCard';
import { Face } from '@/src/core/faces/Face';
import { Worn } from '@/src/core/tags/Worn';
import { fitted } from '@/src/core/tournaments/TournamentCard';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroCard } from '@/src/games/mlbb/heroes/HeroCard';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { GREY, WHITE, type Stage } from '@/src/games/mlbb/season/Film';
import { Burst } from '@/src/games/mlbb/season/motion';
import type { Played } from '@/src/games/mlbb/tournaments/TournamentRecap';
import { fonts } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];
export interface Person { id: number; name: string }

/** The recap's pictures, made in Blender: each tournament type's own scene, then the ones they share. */
export const FILM_ART: Record<string, number> = {
  double_elim: require('@/assets/recap/double_elim.webp') as number,
  round_robin: require('@/assets/recap/round_robin.webp') as number,
  lucky_lives: require('@/assets/recap/lucky_lives.webp') as number,
  climb: require('@/assets/recap/climb.webp') as number,
  king_of_the_hill: require('@/assets/recap/king_of_the_hill.webp') as number,
  bounty: require('@/assets/recap/bounty.webp') as number,
  challenge: require('@/assets/recap/challenge.webp') as number,
  road: require('@/assets/recap/road.webp') as number,
  carry: require('@/assets/recap/carry.webp') as number,
  away: require('@/assets/recap/away.webp') as number,
  cards: require('@/assets/recap/cards.webp') as number,
  final: require('@/assets/recap/final.webp') as number,
  champion: require('@/assets/recap/champion.webp') as number,
};
const DISC = require('@/assets/recap/disc.webp') as number;
const DISC_OFF = require('@/assets/recap/disc-off.webp') as number;
export const CROWN = require('@/assets/tournaments/crown.webp') as number;
export const GOLD = '#FBBF24';
/** How far down the throne's picture the face sits. */
export const SEAT = 0.365;
const SILVER = '#C6CFDF';

/** What it was played for and who played. */
export function Opening({ stage: { w, h, bottom }, title, players }: { stage: Stage; title: string; players: Person[] }) {
  const size = fitted([title], w - 40, 84);
  return (
    <View style={[styles.foot, { bottom: bottom + h * 0.05 }]}>
      <Animated.View entering={FadeInDown.delay(350).duration(500)}>
        <Text fixed numberOfLines={1} style={[styles.display, { fontSize: size, lineHeight: Math.round(size * 1.05), paddingTop: Math.round(size * 0.07) }]} color={WHITE}>{title}</Text>
      </Animated.View>
      <View style={styles.faces}>
        {players.map((p, i) => (
          <Animated.View key={p.id} entering={FadeInDown.delay(650 + i * 110).duration(400)}><Face userId={p.id} name={p.name} size={52} /></Animated.View>
        ))}
      </View>
    </View>
  );
}

export interface RoadStop { key: string; name: string; face: number; faceName: string; score: string; won: boolean }

/** Your matches as discs going up through the light: lit when you won, dark when you lost. */
export function Road({ stage: { w, h, at, bottom }, stops }: { stage: Stage; stops: RoadStop[] }) {
  const disc = Math.min(176, w * 0.44), face = 64;
  const low = h - bottom - 92, high = h * 0.24;
  const gap = stops.length > 1 ? Math.min(160, (low - high) / (stops.length - 1)) : 0;
  const start = low - Math.max(0, (low - high - gap * (stops.length - 1)) / 2);
  const mid = at(0.5, 0).x;
  return stops.map((s, i) => {
    const left = i % 2 === 0, x = mid + (left ? -1 : 1) * w * 0.2, y = start - i * gap;
    return (
      <Animated.View key={s.key} entering={FadeInUp.delay(300 + i * 260).springify().damping(15)} style={StyleSheet.absoluteFill}>
        <Image source={s.won ? DISC : DISC_OFF} style={{ position: 'absolute', left: x - disc / 2, top: y - disc / 4, width: disc, height: disc / 2 }} contentFit="contain" />
        <View style={[{ position: 'absolute', left: x - face / 2, top: y - face + 2 }, !s.won && styles.beaten]}><Face userId={s.face} name={s.faceName} size={face} /></View>
        <View style={[styles.stop, left ? { left: x + disc / 2 + 12 } : { right: w - x + disc / 2 + 12 }, { top: y - 46 }]}>
          <Text fixed style={[styles.score, !left && styles.right]} color={s.won ? WHITE : SILVER}>{s.score}</Text>
          <Text variant="small" numberOfLines={1} style={!left && styles.right} color={SILVER}>{s.name}</Text>
        </View>
      </Animated.View>
    );
  });
}

/** Your best hero's card on the stand. */
export function Carry({ stage: { art, at }, hero, roleColor }: { stage: Stage; hero: Hero; roleColor: string | null }) {
  const width = art * 0.46, foot = at(0.5, 0.655);
  return (
    <Animated.View entering={FadeInUp.delay(300).springify().damping(13)} style={{ position: 'absolute', left: foot.x - width / 2, top: foot.y - (width * 350) / 220 }}>
      <HeroCard hero={hero} roleColor={roleColor} width={width} />
    </Animated.View>
  );
}

/** The closest game you lost, on its stone. */
export function Away({ stage: { art, at }, hero, roleColor, score, against }: { stage: Stage; hero: Hero; roleColor: string | null; score: string; against: string }) {
  const width = art * 0.45, box = at(0.5, 0.335), face = art * 0.24;
  return (
    <Animated.View entering={FadeIn.delay(450).duration(900)} style={[styles.stone, { left: box.x - width / 2, top: box.y, width }]}>
      <View style={styles.beaten}><HeroTile bare round name={hero.name} fill={roleFill(hero.primaryRole, roleColor)} size={face} portraitId={hero.hasPortrait ? hero.id : null} /></View>
      <Text fixed numberOfLines={1} adjustsFontSizeToFit style={[styles.display, styles.carved]} color={SILVER}>{hero.name}</Text>
      <Text fixed style={[styles.display, styles.carvedScore]} color={SILVER}>{score}</Text>
      <Text variant="small" color={GREY} numberOfLines={1}>{`against ${against}`}</Text>
    </Animated.View>
  );
}

/** The cards on the table, with who played each. */
export function PlayedCards({ stage: { w, at }, cards, nameOf }: { stage: Stage; cards: Played[]; nameOf: (id: number) => string }) {
  const k = cards.length, width = k === 1 ? 190 : k === 2 ? 160 : 132, height = (width * 350) / 220;
  const step = k > 1 ? Math.min(width * 0.92, (w - 48 - width) / (k - 1)) : 0, mid = at(0.5, 0.52);
  return cards.map((c, i) => {
    const off = i - (k - 1) / 2;
    return (
      <Animated.View key={c.id} entering={FadeInUp.delay(300 + i * 170).springify().damping(15)} style={{ position: 'absolute', left: mid.x + off * step - width / 2, top: mid.y - height / 2 + Math.abs(off) * 12 }}>
        <View style={[{ transform: [{ rotate: `${off * 6}deg` }], alignItems: 'center' }, c.stopped && styles.beaten]}>
          <PowerCardLite card={c.card} width={width} />
          <View style={styles.player}><Face userId={c.userId} name={nameOf(c.userId)} size={44} /></View>
        </View>
      </Animated.View>
    );
  });
}

/** The two of them on their stands under the clash: the winner's sword holds, the loser's snaps (owner 2027-01-02, a picture, never a video). */
export function Final({ stage: { h, art, at, top }, score, winner, loser }: { stage: Stage; score: string; winner: Person; loser: Person }) {
  const a = at(0.257, 0.676), b = at(0.742, 0.72), big = art * 0.25, small = art * 0.21, under = at(0.5, 0.822).y;
  // Above the blade that flies off.
  const size = Math.round(Math.min(h * 0.13, at(0, 0.272).y - top - 46));
  const name = (p: Person, x: number, won?: boolean) => (
    <View style={[styles.under, { left: x - 90, top: under }]}>
      <Worn userId={p.id} size={26} middle><Text fixed numberOfLines={1} style={[styles.display, styles.name]} color={won ? GOLD : WHITE}>{p.name}</Text></Worn>
    </View>
  );
  return (
    <>
      <Animated.View entering={ZoomIn.delay(900).duration(320)} style={[styles.foot, { top: top + 48 }]}>
        <Text fixed style={[styles.display, { fontSize: size, lineHeight: Math.round(size * 1.04), paddingTop: Math.round(size * 0.07) }]} color={WHITE}>{score}</Text>
      </Animated.View>
      <Animated.View entering={FadeInUp.delay(300).springify().damping(13)} style={{ position: 'absolute', left: a.x - big / 2, top: a.y - big }}><Face userId={winner.id} name={winner.name} size={big} /></Animated.View>
      <Animated.View entering={FadeInUp.delay(480).springify().damping(13)} style={{ position: 'absolute', left: b.x - small / 2, top: b.y - small }}><Face userId={loser.id} name={loser.name} size={small} /></Animated.View>
      {name(winner, a.x, true)}
      {name(loser, b.x)}
    </>
  );
}

/** The champion on the throne, the others' broken swords round it, and the only gold words in the film. */
export function Champion({ stage: { w, h, art, at, bottom }, person, title, how, yours }: { stage: Stage; person: Person; title: string; how: string; yours: boolean }) {
  // A short phone: the words stay under the swords.
  const short = h < 700;
  const face = art * 0.33, seat = at(0.5, SEAT), crown = art * 0.3;
  const size = fitted([person.name], w - 84, short ? 50 : 80);
  return (
    <>
      {yours && <Burst x={seat.x} y={seat.y} delay={900} />}
      <Animated.View entering={ZoomIn.delay(300).duration(420)} style={{ position: 'absolute', left: seat.x - face / 2, top: seat.y - face / 2 }}><Face userId={person.id} name={person.name} size={face} /></Animated.View>
      <Animated.View entering={FadeInUp.delay(750).springify().damping(11)} style={{ position: 'absolute', left: seat.x - crown / 2, top: seat.y - face / 2 - crown * 0.66 }}>
        <Image source={CROWN} style={{ width: crown, height: crown * 0.8 }} contentFit="contain" />
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(950).duration(450)} style={[styles.foot, { bottom: bottom + 52 + 18 }]}>
        <Worn userId={person.id} size={Math.round(size * 0.72)} middle>
          <Text fixed numberOfLines={1} style={[styles.display, { fontSize: size, lineHeight: Math.round(size * 1.05), paddingTop: Math.round(size * 0.07) }]} color={GOLD}>{person.name}</Text>
        </Worn>
        <Text fixed style={[styles.display, styles.title]} color={WHITE}>{title}</Text>
        {!short && <Text color={GREY} style={styles.how}>{how}</Text>}
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  foot: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  display: { fontFamily: fonts.display, letterSpacing: 0.8, textAlign: 'center' },
  faces: { flexDirection: 'row', gap: 12, marginTop: 18 },
  beaten: { opacity: 0.62 },
  stop: { position: 'absolute', width: 96 },
  score: { fontFamily: fonts.display, fontSize: 38, lineHeight: 40, paddingTop: 3, letterSpacing: 0.6 },
  right: { textAlign: 'right' },
  stone: { position: 'absolute', alignItems: 'center' },
  carved: { fontSize: 32, lineHeight: 34, paddingTop: 3, marginTop: 10, maxWidth: '88%' },
  carvedScore: { fontSize: 46, lineHeight: 48, paddingTop: 4 },
  player: { marginTop: -18 },
  under: { position: 'absolute', width: 180, alignItems: 'center' },
  name: { fontSize: 32, lineHeight: 34, paddingTop: 3 },
  title: { fontSize: 30, lineHeight: 32, paddingTop: 3 },
  how: { marginTop: 4 },
});
