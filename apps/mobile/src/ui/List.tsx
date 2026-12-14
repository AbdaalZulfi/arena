import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** A titled group of rows on one card (Settings, PLAN.md 8.6). */
export function Group({
  title,
  help,
  action,
  inSheet,
  small,
  children,
}: {
  title?: string;
  help?: string;
  /** An icon button beside the title (add, refresh). */
  action?: ReactNode;
  /** Inside a bottom sheet: the card takes the page colour so it stands off the sheet. */
  inSheet?: boolean;
  /** A small muted title, like the Appearance label (Settings, user decision 2026-12-14). */
  small?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={styles.group}>
      {(title || action) && (
        <View style={styles.head}>
          <Text variant={small ? 'label' : 'subheading'} muted={small} accessibilityRole="header" style={styles.flex}>
            {title}
          </Text>
          {action}
        </View>
      )}
      <View style={[styles.card, inSheet && styles.cardInSheet]}>{children}</View>
      {help && (
        <Text variant="small" muted>
          {help}
        </Text>
      )}
    </View>
  );
}

/** One row; `divider` for every row after the first. Pass onPress to make the whole row a button. */
export function Row({
  divider,
  onPress,
  label,
  children,
}: {
  divider?: boolean;
  onPress?: () => void;
  /** Accessibility label when the row is a button. */
  label?: string;
  children: ReactNode;
}) {
  const style = [styles.row, divider && styles.divider];
  if (!onPress) return <View style={style}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [...style, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

export const listStyles = StyleSheet.create({
  flex: { flex: 1 },
});

const styles = StyleSheet.create({
  group: { gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', minHeight: space.touch, marginVertical: -space.sm, marginRight: -space.sm },
  flex: { flex: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg, paddingVertical: space.sm },
  cardInSheet: { backgroundColor: colors.bg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surfaceRaised },
});
