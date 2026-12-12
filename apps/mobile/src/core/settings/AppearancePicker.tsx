import { Moon, Smartphone, Sun, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { chooseAppearance, storedAppearance, systemTheme, type AppearanceChoice } from '@/src/theme/appearance';
import { colors, fonts, iconSize, iconStroke, radius, space, themeName } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const options: { value: AppearanceChoice; label: string; icon: LucideIcon }[] = [
  { value: 'system', label: 'System', icon: Smartphone },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

/**
 * System, Light or Dark as one segmented control (PLAN.md 9.3b). The theme is fixed for a run, so
 * picking one that looks different restarts Arena in it; one that looks the same is just stored.
 */
export function AppearancePicker() {
  const [current, setCurrent] = useState<AppearanceChoice>(storedAppearance);

  const pick = (choice: AppearanceChoice) => {
    setCurrent(choice);
    void chooseAppearance(choice, themeName);
  };

  return (
    <View style={styles.root}>
      <Text variant="label" muted>
        Appearance
      </Text>
      <View style={styles.track} accessibilityRole="radiogroup" accessibilityLabel="Appearance">
        {options.map(({ value, label, icon: Icon }) => {
          const on = current === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={label}
              onPress={() => pick(value)}
              style={({ pressed }) => [styles.option, on && styles.on, pressed && !on && styles.pressed]}>
              <Icon size={iconSize.sm} strokeWidth={iconStroke} color={on ? colors.text : colors.textMuted} />
              <Text variant="label" color={on ? colors.text : colors.textMuted} style={on && styles.bold}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text variant="small" muted>
        System is {systemTheme()} now. Arena restarts to switch.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
  track: {
    flexDirection: 'row',
    padding: 3,
    gap: 3,
    borderRadius: radius.surface,
    backgroundColor: colors.surfaceRaised,
  },
  option: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    minHeight: 40,
    borderRadius: radius.control,
  },
  on: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  pressed: { backgroundColor: colors.border },
  bold: { fontFamily: fonts.bold },
});
