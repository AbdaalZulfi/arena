import { Pressable, StyleSheet, View } from 'react-native';

import type { Finish } from '@/src/core/cards/PowerCard';
import { palettes, radius, space, themeName } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const LOOKS: [Finish, string][] = [['rare', 'Rare'], ['legendary', 'Legendary']];

/** Rare or legendary (owner 2027-01-02): how the library's cards are drawn. `stage`: on the dark stage of a card opened big. */
export function RaritySwitch({ on, onChange, stage }: { on: Finish; onChange: (f: Finish) => void; stage?: boolean }) {
  const ink = palettes[stage ? 'dark' : themeName];
  return (
    <View accessibilityRole="tablist" style={[styles.tabs, { backgroundColor: ink.surface, borderColor: ink.border }]}>
      {LOOKS.map(([k, label]) => (
        <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on === k }} onPress={() => onChange(k)}
          style={[styles.tab, on === k && { backgroundColor: ink.surfaceRaised }]}>
          <Text variant="label" color={on === k ? ink.text : ink.textMuted}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: space.xs, padding: space.xs, borderRadius: radius.surface, borderWidth: 1, alignSelf: 'center', width: '100%', maxWidth: 440 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: radius.control },
});
