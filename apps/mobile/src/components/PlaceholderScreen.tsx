import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/src/theme/tokens';

interface Props {
  title: string;
  milestone: string;
}

/** Temporary body for each tab until its milestone builds the real screen. */
export function PlaceholderScreen({ title, milestone }: Props) {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.note}>Built in {milestone}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    gap: 6,
  },
  title: { color: colors.ink, fontSize: 30, fontWeight: '700' },
  note: { color: colors.mute, fontSize: 13 },
});
