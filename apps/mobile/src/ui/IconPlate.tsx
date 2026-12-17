import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { colors, iconSize, iconStroke, radius } from '@/src/theme/tokens';

/** A list row's icon on its small raised plate (Settings rows, the tournament menu). */
export function IconPlate({ icon: Icon, color = colors.text }: { icon: LucideIcon; color?: string }) {
  return (
    <View style={styles.plate}>
      <Icon size={iconSize.sm} strokeWidth={iconStroke} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  plate: { width: 32, height: 32, borderRadius: radius.control, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
});
