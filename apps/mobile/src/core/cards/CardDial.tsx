import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, interpolate, Extrapolation, type SharedValue, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { type Card } from '@/src/core/cards/api';
import { CARD_RATIO, PowerCardLite } from '@/src/core/cards/PowerCard';

/** How far apart cards sit on the dial, and its radius in card widths (the pivot is below the front card). */
const ANGLE = (24 * Math.PI) / 180;
const RADIUS = 2.05;
const SPRING = { damping: 20, stiffness: 170, mass: 0.9 };

export type DialCard = { card: Card; ready: boolean };

/**
 * Your cards on a dial (owner, 2026-12-18): the front card upright and full size, the others turned away
 * along an arc on either side, smaller and dimmer. Swipe to turn it; it settles on the nearest card with
 * a tick; tap a card on the side to bring it forward. A card you can't play now is dark.
 */
export function CardDial({ cards, index, onIndex, cardW }: {
  cards: DialCard[];
  index: number;
  onIndex: (i: number) => void;
  cardW: number;
}) {
  const pos = useSharedValue<number>(index);
  const start = useSharedValue<number>(0);
  const shown = useRef<number>(index);
  const last = cards.length - 1;
  const step = cardW * 0.62;
  const cardH = cardW * CARD_RATIO;

  // Brought forward from outside (a tap, the list changing): turn to it.
  useEffect(() => {
    shown.current = index;
    if (Math.round(pos.value) !== index) pos.value = withSpring(index, SPRING);
  }, [index, pos]);

  const tick = (i: number) => {
    if (i === shown.current) return;
    shown.current = i;
    Haptics.selectionAsync().catch(() => undefined);
    onIndex(i);
  };

  const settle = (to: number) => {
    const i = Math.max(0, Math.min(last, Math.round(to)));
    pos.value = withSpring(i, SPRING);
    tick(i);
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-6, 6])
    .onBegin(() => {
      cancelAnimation(pos);
      start.value = pos.value;
    })
    .onUpdate((e) => {
      let p = start.value - e.translationX / step;
      // Past either end it resists.
      if (p < 0) p *= 0.3;
      if (p > last) p = last + (p - last) * 0.3;
      pos.value = p;
      tick(Math.max(0, Math.min(last, Math.round(p))));
    })
    .onEnd((e) => settle(pos.value - (e.velocityX / step) * 0.12));

  return (
    <GestureDetector gesture={pan}>
      <View style={[styles.dial, { height: cardH * 1.08 }]}>
        {cards.map((c, i) => (
          <DialItem key={c.card.id} card={c.card} ready={c.ready} i={i} pos={pos} cardW={cardW} front={i === index}
            onPress={() => settle(i)} />
        ))}
      </View>
    </GestureDetector>
  );
}

function DialItem({ card, ready, i, pos, cardW, front, onPress }: {
  card: Card;
  ready: boolean;
  i: number;
  pos: SharedValue<number>;
  cardW: number;
  front: boolean;
  onPress: () => void;
}) {
  const r = cardW * RADIUS;
  const style = useAnimatedStyle(() => {
    const d = i - pos.value;
    const a = Math.abs(d);
    const angle = d * ANGLE;
    // Solid cards: the ones at the far ends fade out; depth and "can't play" are a shade over the card.
    return {
      opacity: interpolate(a, [0, 1.8, 2.6], [1, 1, 0], Extrapolation.CLAMP),
      zIndex: Math.round(100 - a * 10),
      transform: [
        { translateX: r * Math.sin(angle) },
        { translateY: r * (1 - Math.cos(angle)) },
        { rotate: `${angle}rad` },
        { scale: interpolate(a, [0, 1, 2], [1, 0.84, 0.7], Extrapolation.CLAMP) },
      ],
    };
  });
  const shade = useAnimatedStyle(() => {
    const a = Math.abs(i - pos.value);
    // Light on the sides, none once it's half way in: the card coming to the front is bright before it gets there.
    const depth = interpolate(a, [0, 0.5, 1, 2], [0, 0, 0.18, 0.45], Extrapolation.CLAMP);
    return { opacity: Math.min(0.8, depth + (ready ? 0 : 0.45)) };
  });
  return (
    <Animated.View style={[styles.item, { width: cardW, marginLeft: -cardW / 2 }, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={front ? card.name : `Bring ${card.name} forward`}
        accessibilityState={{ selected: front, disabled: !ready }} onPress={front ? undefined : onPress}>
        <PowerCardLite card={card} width={cardW} />
        <Animated.View pointerEvents="none" style={[styles.shade, { borderRadius: (11 * cardW) / 228 }, shade]} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dial: { alignSelf: 'stretch' },
  item: { position: 'absolute', top: 0, left: '50%' },
  shade: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: '#05070D' },
});
