import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { useUiScale } from '@/src/theme/scale';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

interface Props {
  title: string;
  onPress: () => void;
  /** primary = the screen's one main action (near-white); quiet = an in-card action; danger. */
  kind?: 'primary' | 'quiet' | 'danger';
  disabled?: boolean;
  busy?: boolean;
}

/** Text buttons are only for primary actions (Spin, Face-off, Save, Sign in, Done), each a short verb (owner 2026-12-18: "Pick", not "Pick your hero"). */
export function Button({ title, onPress, kind = 'primary', disabled, busy }: Props) {
  // Disabled is solid and quiet, never see-through: over a role colour or a picture it stays one clean shape.
  const off = !!disabled && !busy;
  const fg = off ? colors.textMuted : kind === 'primary' ? colors.onAccent : kind === 'danger' ? colors.danger : colors.text;
  // 48px on a normal phone, shrinking with the window, never under the 44px touch minimum.
  const minHeight = Math.max(space.touch, Math.round(48 * useUiScale()));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || busy, busy }}
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.root,
        { minHeight },
        kind === 'primary' && styles.primary,
        kind === 'quiet' && styles.quiet,
        kind === 'danger' && styles.danger,
        pressed && styles.pressed,
        off && styles.off,
        busy && styles.busy,
      ]}>
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text variant="body" style={{ fontFamily: fonts.bold }} color={fg}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: space.edge,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.accent },
  quiet: { backgroundColor: colors.surfaceRaised },
  danger: { borderWidth: 1, borderColor: colors.danger },
  pressed: { opacity: 0.85 },
  off: { backgroundColor: colors.surfaceRaised, borderColor: colors.border },
  busy: { opacity: 0.7 },
});
