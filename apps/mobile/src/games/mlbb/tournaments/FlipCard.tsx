import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { CARD_RATIO, CardBack } from '@/src/core/cards/PowerCard';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroCard } from '@/src/games/mlbb/heroes/HeroCard';

/**
 * A hero card with its back: up goes from 0 (face down) to 1 (face up). Each side shows for its own half of the
 * turn, so nothing relies on hidden back faces, which Android and the web draw differently.
 */
export function FlipCard({ hero, roleColor, width, up }: {
  /** null: a card whose hero isn't known here; it only ever shows its back. */
  hero: MlbbBootstrap['heroes'][number] | null;
  roleColor?: string | null;
  width: number;
  up: SharedValue<number>;
}) {
  const face = useAnimatedStyle(() => ({ opacity: up.value > 0.5 ? 1 : 0, transform: [{ perspective: 900 }, { rotateY: `${(1 - up.value) * 180}deg` }] }));
  const back = useAnimatedStyle(() => ({ opacity: up.value > 0.5 ? 0 : 1, transform: [{ perspective: 900 }, { rotateY: `${up.value * -180}deg` }] }));
  return (
    <View style={{ width, height: width * CARD_RATIO }}>
      <Animated.View style={[StyleSheet.absoluteFill, back]}>
        <CardBack of="hero" width={width} />
      </Animated.View>
      {hero && (
        <Animated.View style={[StyleSheet.absoluteFill, face]}>
          <HeroCard hero={hero} roleColor={roleColor} width={width} />
        </Animated.View>
      )}
    </View>
  );
}
