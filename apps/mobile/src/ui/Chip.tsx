import { Pressable, StyleSheet } from 'react-native';

import { colors, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** A single choice in a small set (who, which role, which game). */
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.chip, on && styles.on]}>
      <Text variant="label" color={on ? colors.text : colors.textMuted}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  on: { borderColor: colors.text, backgroundColor: colors.surfaceRaised },
});
