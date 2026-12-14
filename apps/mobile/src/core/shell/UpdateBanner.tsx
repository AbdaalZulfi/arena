import { Download } from 'lucide-react-native';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { WEB_URL } from '@/src/core/config';
import { useAndroidRelease } from '@/src/core/shell/appRelease';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** Under the header when a newer Android app is out (PLAN.md 3.10): one line and Install. */
export function UpdateBanner() {
  const release = useAndroidRelease();
  if (!release.data?.updateAvailable) return null;
  return (
    <View style={styles.bar}>
      <Download size={iconSize.sm} strokeWidth={iconStroke} color={colors.text} />
      <Text style={styles.flex} numberOfLines={1}>
        A new Arena app is ready.
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Install the new Arena app"
        onPress={() => void Linking.openURL(`${WEB_URL}/arena.apk`)}
        hitSlop={6}
        style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
        <Text variant="label" color={colors.onAccent}>
          Install
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginHorizontal: space.edge,
    marginBottom: space.sm,
    paddingLeft: space.md,
    paddingRight: space.xs,
    paddingVertical: space.xs,
    borderRadius: radius.surface,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  flex: { flex: 1 },
  pill: { height: 34, paddingHorizontal: space.lg, borderRadius: radius.full, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
});
