import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { colors, radius, space } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

/** The heroes of a hand (three; four or five with a power card), side by side; tap one to choose it. */
export function HeroChoices({ boot, heroes, chosenId, onChoose, tile, readOnly, gone = [] }: {
  boot: MlbbBootstrap;
  heroes: MlbbBootstrap['heroes'];
  chosenId: number | null;
  onChoose: (id: number) => void;
  /** The portraits' size; by default as big as the hand allows in a sheet. */
  tile?: number;
  /** A hand you only look at (the other player's, after a Peek): nothing to tap. */
  readOnly?: boolean;
  /** Heroes a card took out of this hand (owner 2026-12-18): still in sight, greyed, with what happened to them. */
  gone?: { hero: MlbbBootstrap['heroes'][number]; label: string }[];
}) {
  const count = heroes.length + gone.length;
  const size = Math.min(tile ?? 92, count <= 3 ? 92 : count === 4 ? 68 : 52);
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
            <HeroTile bare name={h.name} fill={roleFill(h.primaryRole, look?.color)} size={size} portraitId={h.hasPortrait ? h.id : null} />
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
      {gone.map(({ hero, label }) => (
        <View key={`gone-${hero.id}`} style={[styles.card, styles.gone]} accessible accessibilityLabel={`${hero.name}: ${label}`}>
          <View style={styles.faded}>
            <HeroTile bare name={hero.name} fill={roleFill(hero.primaryRole, boot.roles.find((r) => r.name === hero.primaryRole)?.color)} size={size} portraitId={hero.hasPortrait ? hero.id : null} />
          </View>
          <Text variant="label" numberOfLines={1} muted style={styles.center}>
            {label}
          </Text>
        </View>
      ))}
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
  gone: { backgroundColor: 'transparent', borderColor: colors.border, borderStyle: 'dashed' },
  faded: { opacity: 0.3 },
});
