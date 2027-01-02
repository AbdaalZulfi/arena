import * as Haptics from 'expo-haptics';
import { Ban, ChessKnight, Copy, HandGrab, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeOut, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { CARD_RATIO } from '@/src/core/cards/PowerCard';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { FlipCard } from '@/src/games/mlbb/tournaments/FlipCard';
import { colors } from '@/src/theme/tokens';

type Hero = MlbbBootstrap['heroes'][number];

export interface FanCard {
  key: string;
  /** null: face down, its hero isn't known here. */
  hero: Hero | null;
  /** A power card took it out of this hand: still in sight, faded, with what happened to it. */
  gone?: 'taken' | 'thrown';
  /** A power card copied it into the other hand: yours still. */
  copied?: boolean;
  /** The Joust: the hero you took in your last game, for this one only. */
  horse?: boolean;
}

/** How far the chosen card comes up out of the hand. */
const NUDGE = 20;
const MOVE = { duration: 380, easing: Easing.bezier(0.2, 0.8, 0.3, 1) };
const TURN = { duration: 420, easing: Easing.inOut(Easing.cubic) };
/** The deal, in milliseconds: between two cards, and the wait before they turn over. */
const DEAL = { apart: 170, hold: 380, turn: 190 };

interface Spot {
  x: number;
  y: number;
  lean: number;
}

/** How tall the fan is with cards this wide: the chosen one up, the outer ones a little lower. */
export const fanHeight = (cardW: number): number => Math.round(cardW * CARD_RATIO + NUDGE + cardW * 0.08 + 8);

/**
 * Where card n of a hand lies, as its top left corner. Side by side while they fit; more than that
 * overlap, and open up after the chosen one so it is seen whole.
 */
function spotOf(n: number, count: number, chosen: number, cardW: number, width: number): Spot {
  const all = Math.min(width - cardW - 36, cardW * 1.07 * (count - 1));
  const even = all / Math.max(1, count - 1);
  const open = count > 2 && chosen >= 0 && chosen < count - 1 && even < cardW * 0.9 ? cardW * 0.94 : even;
  const rest = count > 2 ? (all - open) / (count - 2) : even;
  const along = open === even ? n * even : n <= chosen ? n * rest : (n - 1) * rest + open;
  // -1 at the left end, 1 at the right.
  const off = all > 0 ? (along / all - 0.5) * 2 : 0;
  return {
    x: width / 2 - all / 2 + along - cardW / 2,
    y: NUDGE + 4 + off * off * cardW * (count > 3 ? 0.08 : 0.05) - (n === chosen ? NUDGE : 0),
    lean: off * (count > 3 ? 7 : 3.5),
  };
}

/** How a card comes onto the page: dealt from the middle, up from below (new in the hand), or there already. */
type Enter = 'deal' | 'arrive' | 'there';

function Card({ card, spot, hidden, cardW, width, index, count, enter, roleColor, chosen, disabled, onPress, onHold }: {
  card: FanCard;
  spot: Spot;
  /** In the hand that isn't on show: beside the page, out of sight. */
  hidden: boolean;
  cardW: number;
  width: number;
  index: number;
  count: number;
  enter: Enter;
  roleColor?: string | null;
  chosen: boolean;
  disabled: boolean;
  onPress: () => void;
  onHold?: () => void;
}) {
  // Only how it first came matters, not what the hand is doing now.
  const [came] = useState<Enter>(enter);
  const begun = useRef<boolean>(false);
  const turned = useRef<boolean>(false);
  const cardH = cardW * CARD_RATIO;
  const dealt = came === 'deal', arrived = came === 'arrive';
  const x = useSharedValue<number>(dealt || arrived ? width / 2 - cardW / 2 : spot.x);
  const y = useSharedValue<number>(dealt ? -cardH * 1.4 : arrived ? cardH + 60 : spot.y);
  const lean = useSharedValue<number>(dealt ? -20 : arrived ? -25 : spot.lean);
  const seen = useSharedValue<number>(dealt || arrived || hidden ? 0 : 1);
  const up = useSharedValue<number>(came === 'there' && !hidden && card.hero ? 1 : 0);
  const faded = card.gone ? 0.35 : 1;

  useEffect(() => {
    const wait = begun.current ? 0 : dealt ? index * DEAL.apart : arrived ? 120 + index * 60 : 0;
    begun.current = true;
    x.value = withDelay(wait, withTiming(spot.x, MOVE));
    y.value = withDelay(wait, withTiming(spot.y, MOVE));
    lean.value = withDelay(wait, withTiming(spot.lean, MOVE));
    seen.value = withDelay(wait, withTiming(hidden ? 0 : faded, { duration: 220 }));
    // The way it came is fixed; only its place moves it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spot.x, spot.y, spot.lean, hidden, faded]);

  const faceUp = card.hero !== null && !hidden;
  useEffect(() => {
    // A hand that goes out of sight keeps its faces: only a hero coming into view turns a card.
    if (!faceUp || turned.current) return;
    turned.current = true;
    const wait = dealt ? count * DEAL.apart + DEAL.hold + index * DEAL.turn : arrived ? 620 + index * 60 : up.value === 1 ? 0 : 450 + index * DEAL.turn;
    up.value = withDelay(wait, withTiming(1, TURN));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faceUp]);

  const style = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${lean.value}deg` }] }));
  const name = card.hero ? card.hero.name : `Hero ${index + 1}, face down`;
  const Mark: LucideIcon | null = card.gone === 'taken' ? HandGrab : card.gone === 'thrown' ? Ban : card.horse ? ChessKnight : card.copied ? Copy : null;
  return (
    <Animated.View exiting={FadeOut.duration(220)} pointerEvents={hidden ? 'none' : 'auto'} aria-hidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={[styles.card, { width: cardW, height: cardH, zIndex: card.gone ? 1 : 2 + index }]}>
      <Animated.View style={style}>
        <Pressable accessibilityRole={card.gone ? 'image' : 'radio'} aria-checked={card.gone ? undefined : chosen} aria-disabled={card.gone ? undefined : disabled}
          accessibilityLabel={card.gone ? `${name}: gone` : card.horse ? `${name}, taken with your last win` : card.copied ? `${name}, copied` : name} accessibilityHint={onHold ? 'Hold for details' : undefined}
          disabled={hidden || !!card.gone}
          onPress={disabled ? undefined : () => {
            onPress();
            Haptics.selectionAsync().catch(() => undefined);
          }}
          onLongPress={onHold} delayLongPress={350}>
          <FlipCard hero={card.hero} roleColor={roleColor} width={cardW} up={up} />
          {Mark && (
            <View style={styles.mark}>
              <Mark size={12} strokeWidth={2.5} color={colors.text} />
            </View>
          )}
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

/**
 * Your hand on the match page: hero cards as a fan (owner 2027-01-01). A tap brings a card up, which is the
 * choice; a second tap puts it back; holding one opens the hero's details. `deal`: the first time a game is opened
 * its cards are dealt and turn over; after that they are simply there. A hero that joins the hand later
 * (Reroll, Rampage, Steal) comes up from below and turns over, one that leaves fades out. `theirs` is the other
 * player's hand while a power card has opened it, beside the page until `side` is 1.
 */
export function HandFan({ mine, theirs, side, width, cardW, deal, roleColorOf, chosen, target, locked, onChoose, onTarget, onHold }: {
  mine: FanCard[];
  theirs: FanCard[];
  side: 0 | 1;
  width: number;
  cardW: number;
  deal: boolean;
  roleColorOf: (hero: Hero) => string | null | undefined;
  /** The key of the card that is up in your hand, and in theirs. */
  chosen: string | null;
  target: string | null;
  /** Nothing in your hand can be chosen any more. */
  locked: boolean;
  onChoose: (card: FanCard) => void;
  /** Given while you have to point at one of theirs; otherwise their cards are only looked at. */
  onTarget?: (card: FanCard, index: number) => void;
  onHold: (hero: Hero) => void;
}) {
  const [dealing, setDealing] = useState<boolean>(deal);
  const shown = useRef<boolean>(false);
  const first = !shown.current;
  useEffect(() => {
    shown.current = true;
    if (!dealing) return;
    const t = setTimeout(() => setDealing(false), mine.length * (DEAL.apart + DEAL.turn) + DEAL.hold + 250);
    return () => clearTimeout(t);
    // Once, with the hand it was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hand = (cards: FanCard[], whose: 0 | 1) => {
    const up = cards.findIndex((c) => c.key === (whose ? target : chosen));
    // The hand that isn't on show waits beside the page: theirs to the right, yours to the left.
    const away = whose === side ? 0 : (whose ? 1 : -1) * width * 1.05;
    return cards.map((card, n) => {
      const spot = spotOf(n, cards.length, up, cardW, width);
      const hero = card.hero;
      return (
        <Card key={`${whose}-${card.key}`} card={card} spot={{ ...spot, x: spot.x + away }} hidden={away !== 0} cardW={cardW} width={width} index={n} count={cards.length}
          enter={whose ? 'there' : first ? (deal ? 'deal' : 'there') : 'arrive'}
          roleColor={hero ? roleColorOf(hero) : null}
          chosen={n === up}
          disabled={dealing || (whose ? !onTarget : locked)}
          onPress={() => (whose ? onTarget?.(card, n) : onChoose(card))}
          onHold={hero && !dealing ? () => onHold(hero) : undefined} />
      );
    });
  };
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={side ? 'Their hand' : 'Your hand'} style={{ width, height: fanHeight(cardW) }}>
      {hand(theirs, 1)}
      {hand(mine, 0)}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', left: 0, top: 0 },
  // On the left: the next card lies over the right side.
  mark: { position: 'absolute', top: -6, left: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
});
