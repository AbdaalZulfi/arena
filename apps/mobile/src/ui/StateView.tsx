import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { colors, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** A centred loading spinner or a short muted message. */
export function StateView({ loading, message }: { loading?: boolean; message?: string }) {
  return (
    <View style={styles.root}>
      {loading ? <ActivityIndicator color={colors.textMuted} /> : <Text muted>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.edge },
});
