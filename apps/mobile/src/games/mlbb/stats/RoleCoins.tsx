import type { RoleBest } from '@arena/shared';
import { Image, StyleSheet, View } from 'react-native';

import { colors, fonts, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** One gold coin per role, by the role's icon: its mark from the die, on its own colour (made in Blender). */
export const COINS: Record<string, number | undefined> = {
  swords: require('@/assets/stats/role-swords.webp') as number,
  shield: require('@/assets/stats/role-shield.webp') as number,
  slice: require('@/assets/stats/role-slice.webp') as number,
  'wand-sparkles': require('@/assets/stats/role-wand-sparkles.webp') as number,
  crosshair: require('@/assets/stats/role-crosshair.webp') as number,
  'heart-plus': require('@/assets/stats/role-heart-plus.webp') as number,
};

/** The best player in each role (PLAN.md 8.4; owner 2027-01-02: "the best in roles is perfect"). */
export function RoleCoins({ best, roles, nameOf, columns }: {
  best: RoleBest[];
  roles: { name: string; icon?: string | null }[];
  nameOf: (id: number) => string;
  columns: number;
}) {
  return (
    <View style={styles.grid}>
      {best.map((b) => {
        const coin = COINS[roles.find((r) => r.name === b.role)?.icon ?? ''];
        const who = b.userIds.map(nameOf).join(', ');
        return (
          <View key={b.role} style={[styles.cell, { width: `${100 / columns}%` }]} accessible
            accessibilityLabel={who ? `${b.role}: ${who}, ${b.wins} of ${b.played} won` : `${b.role}: nobody yet`}>
            {coin ? <Image source={coin} fadeDuration={0} style={[styles.coin, !who && styles.open]} /> : <Text variant="label">{b.role}</Text>}
            <Text style={styles.who} color={who ? colors.text : colors.textMuted} numberOfLines={1}>
              {who || 'Nobody yet'}
            </Text>
            {who ? (
              <Text variant="small" muted>
                {b.wins} of {b.played} won
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg },
  cell: { alignItems: 'center', paddingHorizontal: 2 },
  coin: { width: 100, height: 100, marginBottom: 2 },
  open: { opacity: 0.35 },
  who: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
});
