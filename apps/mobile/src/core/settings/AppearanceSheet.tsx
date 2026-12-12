import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Check, Moon, Smartphone, Sun, type LucideIcon } from 'lucide-react-native';
import type { RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { chooseAppearance, systemTheme, type AppearanceChoice } from '@/src/theme/appearance';
import { colors, fonts, iconSize, iconStroke, radius, space, themeName } from '@/src/theme/tokens';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

const options: { value: AppearanceChoice; label: string; icon: LucideIcon }[] = [
  { value: 'system', label: 'System', icon: Smartphone },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

export const appearanceLabel = (choice: AppearanceChoice): string =>
  options.find((o) => o.value === choice)?.label ?? 'System';

/**
 * System, Light or Dark (PLAN.md 9.3b). The theme is fixed for a run, so picking one that looks
 * different restarts Arena in it; one that looks the same is just stored.
 */
export function AppearanceSheet({
  ref,
  current,
  onChange,
}: {
  ref: RefObject<BottomSheetModal | null>;
  current: AppearanceChoice;
  onChange: (choice: AppearanceChoice) => void;
}) {
  const pick = async (choice: AppearanceChoice) => {
    onChange(choice);
    const restarting = await chooseAppearance(choice, themeName);
    if (!restarting) ref.current?.dismiss();
  };

  return (
    <Sheet ref={ref} title="Appearance" closable={false}>
      <View style={styles.list} accessibilityRole="radiogroup">
        {options.map(({ value, label, icon: Icon }, i) => {
          const on = current === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={label}
              onPress={() => void pick(value)}
              style={({ pressed }) => [styles.item, i > 0 && styles.divider, pressed && styles.pressed]}>
              <Icon size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
              <Text style={[styles.flex, on && styles.bold]}>{label}</Text>
              {value === 'system' && (
                <Text variant="label" muted>
                  {systemTheme() === 'light' ? 'Light now' : 'Dark now'}
                </Text>
              )}
              {on && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
            </Pressable>
          );
        })}
      </View>
      <Text variant="small" muted>
        Arena restarts to switch.
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surfaceRaised },
  flex: { flex: 1 },
  bold: { fontFamily: fonts.bold },
});
