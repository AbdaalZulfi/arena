import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { colors, radius, space } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

/** The heroes of a hand (three; four or five with a power card), side by side; tap one to choose it. */
export function HeroChoices({ boot, heroes, chosenId, onChoose, tile, readOnly }: {
  boot: MlbbBootstrap;
  heroes: MlbbBootstrap['heroes'];
  chosenId: number | null;
  onChoose: (id: number) => void;
  /** The portraits' size; by default as big as the hand allows in a sheet. */
  tile?: number;
  /** A hand you only look at (the other player's, after a Peek): nothing to tap. */
  readOnly?: boolean;
}) {
  return (
    <View style={styles.cards}>
      {heroes.map((h) => {
        const on = h.id === chosenId;
        const look = boot.roles.find((r) => r.name === h.primaryRole);
        return (
          <Pressable key={h.id} accessibilityRole={readOnly ? 'image' : 'radio'} accessibilityState={readOnly ? undefined : { checked: on }} accessibilityLabel={h.name} disabled={readOnly}
            onPress={() => {
              onChoose(h.id);
              Haptics.selectionAsync().catch(() => undefined);
            }}
            style={({ pressed }) => [styles.card, on && styles.cardOn, pressed && styles.pressed]}>
            <HeroTile bare name={h.name} fill={roleFill(h.primaryRole, look?.color)} size={Math.min(tile ?? 92, heroes.length <= 3 ? 92 : heroes.length === 4 ? 68 : 52)} portraitId={h.hasPortrait ? h.id : null} />
            <Text variant="label" numberOfLines={1} style={styles.center}>
              {h.name}
            </Text>
            {on && (
              <View style={styles.tick}>
                <Check size={13} strokeWidth={3} color={colors.onAccent} />
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  cards: { flexDirection: 'row', gap: space.sm },
  card: { flex: 1, alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.control, backgroundColor: colors.surfaceRaised, borderWidth: 2, borderColor: 'transparent' },
  cardOn: { borderColor: colors.text },
  pressed: { opacity: 0.8 },
  tick: { position: 'absolute', top: space.xs, right: space.xs, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
});
