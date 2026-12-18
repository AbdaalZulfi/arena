import { Ban, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { colors, iconStroke, radius, space } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];
type Role = MlbbBootstrap['roles'][number];

const SIZE = 56;

/**
 * Banned heroes as a row of small portraits, each with a ban badge and its name under it. With
 * onRemove, tapping one unbans it; with onAdd, the row ends in a + avatar (user decision 2026-12-14).
 * locked: the game's own bans (owner 2026-12-18: the heroes MLBB's 1v1 mode bans), which stay on.
 */
export function BannedHeroes({
  heroIds,
  heroes,
  roles,
  onRemove,
  onAdd,
  locked = [],
}: {
  locked?: number[];
  heroIds: number[];
  heroes: Hero[];
  roles: Role[];
  onRemove?: (id: number) => void;
  onAdd?: () => void;
}) {
  return (
    <View style={styles.row}>
      {heroIds.map((id) => {
        const hero = heroes.find((h) => h.id === id);
        if (!hero) return null;
        const role = roles.find((r) => r.name === hero.primaryRole);
        const face = (
          <>
            <View>
              <HeroTile name={hero.name} fill={roleFill(hero.primaryRole, role?.color)} size={SIZE} round portraitId={hero.hasPortrait ? hero.id : null} />
              <View style={styles.badge}>
                <Ban size={14} strokeWidth={2.5} color={colors.onColor} />
              </View>
            </View>
            <Text variant="small" numberOfLines={1} style={styles.name}>
              {hero.name}
            </Text>
          </>
        );
        return onRemove && !locked.includes(id) ? (
          <Pressable key={id} accessibilityRole="button" accessibilityLabel={`Unban ${hero.name}`} onPress={() => onRemove(id)}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
            {face}
          </Pressable>
        ) : (
          <View key={id} style={styles.item} accessible accessibilityLabel={`${hero.name}, banned`}>
            {face}
          </View>
        );
      })}
      {onAdd && (
        <Pressable accessibilityRole="button" accessibilityLabel="Ban a hero" onPress={onAdd} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
          <View style={styles.add}>
            <Plus size={22} strokeWidth={iconStroke} color={colors.textMuted} />
          </View>
          <Text variant="small" muted style={styles.name}>
            Ban
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  item: { width: SIZE + space.sm, alignItems: 'center', gap: space.xs, borderRadius: radius.surface },
  pressed: { opacity: 0.7 },
  name: { maxWidth: SIZE + space.sm, textAlign: 'center' },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.danger,
    borderWidth: 2,
    borderColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.track,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
