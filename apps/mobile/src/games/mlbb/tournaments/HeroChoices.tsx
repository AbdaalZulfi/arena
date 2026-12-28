import * as Haptics from 'expo-haptics';
import { Ban, Check, Copy, HandGrab, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { colors, radius, space } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

/** What a card did to a hero of your hand, as a small badge on its portrait's corner (owner 2026-12-18). */
function Mark({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <View style={styles.mark}>
      <Icon size={12} strokeWidth={2.5} color={colors.text} />
    </View>
  );
}

/** The heroes of a hand (three; four or five with a power card), side by side; tap one to choose it. */
export function HeroChoices({ boot, heroes, chosenId, onChoose, onHold, tile, readOnly, gone = [], copied = [] }: {
  boot: MlbbBootstrap;
  heroes: MlbbBootstrap['heroes'];
  chosenId: number | null;
  onChoose: (id: number) => void;
  /** Holding a hero (owner 2026-12-27): its details, without choosing it. */
  onHold?: (id: number) => void;
  /** The portraits' size; by default as big as the hand allows in a sheet. */
  tile?: number;
  /** A hand you only look at (the other player's, after a Peek): nothing to tap. */
  readOnly?: boolean;
  /** Heroes a card took out of this hand (owner 2026-12-18): still in sight, greyed, with what happened to them. */
  gone?: { hero: MlbbBootstrap['heroes'][number]; label: string; by: string }[];
  /** Heroes of this hand a card copied into the other player's: yours still, with a badge. */
  copied?: number[];
}) {
  const count = heroes.length + gone.length;
  const size = Math.min(tile ?? 92, count <= 3 ? 92 : count === 4 ? 68 : 52);
  return (
    <View style={styles.cards}>
      {heroes.map((h) => {
        const on = h.id === chosenId;
        const look = boot.roles.find((r) => r.name === h.primaryRole);
        const wasCopied = copied.includes(h.id);
        return (
          <Pressable key={h.id} accessibilityRole={readOnly ? 'image' : 'radio'} accessibilityState={readOnly ? undefined : { checked: on }} accessibilityLabel={wasCopied ? `${h.name}, copied` : h.name} disabled={readOnly}
            onPress={() => {
              onChoose(h.id);
              Haptics.selectionAsync().catch(() => undefined);
            }}
            onLongPress={onHold ? () => onHold(h.id) : undefined}
            delayLongPress={350}
            accessibilityHint={onHold ? 'Hold for details' : undefined}
            style={({ pressed }) => [styles.card, on && styles.cardOn, pressed && styles.pressed]}>
            <View>
              <HeroTile bare name={h.name} fill={roleFill(h.primaryRole, look?.color)} size={size} portraitId={h.hasPortrait ? h.id : null} />
              {wasCopied && <Mark icon={Copy} />}
            </View>
            <Text variant="label" numberOfLines={1} style={styles.center}>
              {h.name}
            </Text>
            {on && (
              // The badge has the right corner; the tick moves over.
              <View style={[styles.tick, wasCopied && styles.tickLeft]}>
                <Check size={13} strokeWidth={3} color={colors.onAccent} />
              </View>
            )}
          </Pressable>
        );
      })}
      {gone.map(({ hero, label, by }) => (
        <View key={`gone-${hero.id}`} style={[styles.card, styles.gone]} accessible accessibilityLabel={`${hero.name}: ${label}`}>
          <View>
            <View style={styles.faded}>
              <HeroTile bare name={hero.name} fill={roleFill(hero.primaryRole, boot.roles.find((r) => r.name === hero.primaryRole)?.color)} size={size} portraitId={hero.hasPortrait ? hero.id : null} />
            </View>
            {/* Thrown away (Sabotage), or in the other player's hand now. */}
            <Mark icon={by === 'sabotage' || by === 'gauntlet' ? Ban : HandGrab} />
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
  tickLeft: { right: undefined, left: space.xs },
  mark: { position: 'absolute', top: -5, right: -5, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  gone: { backgroundColor: 'transparent', borderColor: colors.border, borderStyle: 'dashed' },
  faded: { opacity: 0.3 },
});
