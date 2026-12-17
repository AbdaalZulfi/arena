import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { radius } from '@/src/theme/tokens';
import { INK } from '@/src/ui/press/press';
import { Text } from '@/src/ui/Text';

/** The one action on a poster page. Its colours are the print's, so it's right in the light theme too. */
export function PressButton({ title, onPress, busy, disabled }: { title: string; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ busy, disabled }} disabled={busy || disabled}
      onPress={onPress} style={({ pressed }) => [styles.root, (pressed || disabled) && styles.dim]}>
      {busy ? <ActivityIndicator color={INK.sheet} /> : <Text variant="subheading" color={INK.sheet}>{title}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { minHeight: 52, borderRadius: radius.surface, alignItems: 'center', justifyContent: 'center', backgroundColor: INK.paper },
  dim: { opacity: 0.75 },
});
