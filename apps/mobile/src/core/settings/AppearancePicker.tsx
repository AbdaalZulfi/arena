import { Moon, Smartphone } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { chooseAppearance, storedAppearance, systemTheme, type AppearanceChoice } from '@/src/theme/appearance';
import { colors, iconSize, iconStroke, radius, space, themeName } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';
import { Toggle } from '@/src/ui/Toggle';

/**
 * Appearance as two switches (user decision 2026-12-12): "Match my phone" (System), and "Dark
 * mode", which shows the phone's choice while matching and is yours to flip when not. The theme is
 * fixed for a run, so a change that looks different restarts Arena (PLAN.md 9.3b).
 */
export function AppearancePicker() {
  const [choice, setChoice] = useState<AppearanceChoice>(storedAppearance);
  const matching = choice === 'system';
  const dark = matching ? systemTheme() === 'dark' : choice === 'dark';

  const set = (next: AppearanceChoice) => {
    setChoice(next);
    void chooseAppearance(next, themeName);
  };

  return (
    <View style={styles.root}>
      <Text variant="label" muted>
        Appearance
      </Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.icon}>
            <Smartphone size={iconSize.sm} strokeWidth={iconStroke} color={colors.text} />
          </View>
          <Text style={styles.flex}>Match my phone</Text>
          <Toggle
            value={matching}
            // Turning it off keeps today's look, so nothing jumps; the Dark mode switch takes over.
            onValueChange={(on) => set(on ? 'system' : themeName)}
            accessibilityLabel="Match my phone's light or dark setting"
          />
        </View>
        <View style={[styles.row, styles.divider, matching && styles.dim]}>
          <View style={styles.icon}>
            <Moon size={iconSize.sm} strokeWidth={iconStroke} color={colors.text} />
          </View>
          <View style={styles.flex}>
            <Text>Dark mode</Text>
            {matching && (
              <Text variant="small" muted>
                Your phone is {systemTheme()} now
              </Text>
            )}
          </View>
          <Toggle value={dark} disabled={matching} onValueChange={(on) => set(on ? 'dark' : 'light')} accessibilityLabel="Dark mode" />
        </View>
      </View>
      <Text variant="small" muted>
        Arena restarts to switch.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
  card: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  dim: { opacity: 0.55 },
  icon: {
    width: 32,
    height: 32,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
  flex: { flex: 1 },
});
