import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { useUiScale } from '@/src/theme/scale';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';

interface Props {
  icon: LucideIcon;
  /** Read by screen readers; icon-only buttons always need one. */
  label: string;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
}

/** Every secondary action is an icon-only button with a 44px hit area (PLAN.md 8). */
export function IconButton({ icon: Icon, label, onPress, color = colors.text, disabled }: Props) {
  const iconPx = Math.round(iconSize.lg * Math.min(1, useUiScale()));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => [styles.root, pressed && styles.pressed, disabled && styles.disabled]}>
      <Icon size={iconPx} strokeWidth={iconStroke} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    width: space.touch,
    height: space.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
  },
  pressed: { backgroundColor: colors.surfaceRaised },
  disabled: { opacity: 0.4 },
});
