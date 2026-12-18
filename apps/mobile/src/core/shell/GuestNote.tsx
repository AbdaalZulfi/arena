import { useRouter } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Text } from '@/src/ui/Text';

/**
 * What a guest doesn't see, said once where it would be (owner 2026-12-18: guests get a taste of Arena,
 * not everything): one line and Sign in.
 */
export function GuestNote({ text }: { text: string }) {
  const router = useRouter();
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Lock size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
        <Text muted style={styles.flex}>{text}</Text>
      </View>
      <Button title="Sign in" kind="quiet" onPress={() => router.push('/sign-in')} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.surface, padding: space.lg, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
