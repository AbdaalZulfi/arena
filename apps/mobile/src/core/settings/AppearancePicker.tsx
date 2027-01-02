import { Moon, Smartphone } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { chooseAppearance, storedAppearance, type AppearanceChoice } from '@/src/theme/appearance';
import { colors, iconSize, iconStroke, space, themeName } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';
import { Toggle } from '@/src/ui/Toggle';

/**
 * Appearance as two switches (user decision 2026-12-12), as rows of the profile's list: "Match my phone"
 * (System), and "Dark mode", there only when not matching (2027-01-02; it was greyed out before). The theme
 * is fixed for a run, so a change that looks different restarts Arena (PLAN.md 9.3b). `divider`: a line over the first row.
 */
export function AppearanceRows({ divider }: { divider: boolean }) {
  const [choice, setChoice] = useState<AppearanceChoice>(storedAppearance);
  const matching = choice === 'system';

  const set = (next: AppearanceChoice) => {
    setChoice(next);
    void chooseAppearance(next, themeName);
  };

  return (
    <>
      <View style={[styles.row, divider && styles.divider]}>
        <Smartphone size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
        <Text style={styles.flex}>Match my phone</Text>
        <Toggle
          value={matching}
          // Turning it off keeps today's look, so nothing jumps; the Dark mode switch takes over.
          onValueChange={(on) => set(on ? 'system' : themeName)}
          accessibilityLabel="Match my phone's light or dark setting"
        />
      </View>
      {!matching && (
        <View style={[styles.row, styles.divider]}>
          <Moon size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
          <Text style={styles.flex}>Dark mode</Text>
          <Toggle value={choice === 'dark'} onValueChange={(on) => set(on ? 'dark' : 'light')} accessibilityLabel="Dark mode" />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1 },
});
