import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { chooseAppearance, storedAppearance, systemTheme, type AppearanceChoice } from '@/src/theme/appearance';
import { colors, fonts, palettes, radius, space, themeName } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

type Palette = (typeof palettes)[keyof typeof palettes];

const options: { value: AppearanceChoice; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** A tiny screen in one palette: a page, a card with two text lines, the amber winner dot. */
function Mini({ p }: { p: Palette }) {
  return (
    <View style={[styles.mini, { backgroundColor: p.bg }]}>
      <View style={[styles.miniCard, { backgroundColor: p.surface, borderColor: p.border }]}>
        <View style={styles.miniLine}>
          <View style={[styles.dot, { backgroundColor: p.winnerEdge }]} />
          <View style={[styles.bar, { backgroundColor: p.text, width: '60%' }]} />
        </View>
        <View style={[styles.bar, { backgroundColor: p.textMuted, width: '80%' }]} />
        <View style={[styles.bar, { backgroundColor: p.textMuted, width: '45%' }]} />
      </View>
    </View>
  );
}

/**
 * System, Light or Dark as three preview tiles (user decision 2026-12-12: the segmented control
 * looked flat). Each tile is a tiny screen in that theme; System is half and half. The theme is
 * fixed for a run, so picking one that looks different restarts Arena; one that looks the same
 * is only stored (PLAN.md 9.3b).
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
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Appearance">
        {options.map(({ value, label }) => {
          const on = current === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={value === 'system' ? `System, ${systemTheme()} now` : label}
              onPress={() => pick(value)}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
              <View style={[styles.frame, on && styles.frameOn]}>
                {value === 'system' ? (
                  <View style={styles.split}>
                    <View style={styles.half}>
                      <Mini p={palettes.light} />
                    </View>
                    <View style={styles.half}>
                      <Mini p={palettes.dark} />
                    </View>
                  </View>
                ) : (
                  <Mini p={palettes[value]} />
                )}
                {on && (
                  <View style={styles.tick}>
                    <Check size={12} strokeWidth={3} color={colors.onAccent} />
                  </View>
                )}
              </View>
              <Text variant="label" style={on ? styles.labelOn : undefined} color={on ? colors.text : colors.textMuted}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text variant="small" muted>
        System follows your phone (it&apos;s {systemTheme()} now). Arena restarts to switch.
      </Text>
    </View>
  );
}

const TILE_H = 76;

const styles = StyleSheet.create({
  root: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  option: { flex: 1, alignItems: 'center', gap: space.xs },
  pressed: { opacity: 0.8 },
  frame: {
    alignSelf: 'stretch',
    height: TILE_H,
    borderRadius: radius.surface + 2,
    borderWidth: 2,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  frameOn: { borderColor: colors.text },
  split: { flex: 1, flexDirection: 'row' },
  half: { flex: 1, overflow: 'hidden' },
  mini: { flex: 1, padding: 8, justifyContent: 'center' },
  miniCard: { borderRadius: 4, borderWidth: 1, padding: 6, gap: 4 },
  miniLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  bar: { height: 4, borderRadius: 2 },
  tick: {
    position: 'absolute',
    right: 5,
    top: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  labelOn: { fontFamily: fonts.bold },
});
