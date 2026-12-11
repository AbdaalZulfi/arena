import type { components } from '@arena/shared';
import { Check, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

type Season = components['schemas']['SeasonDto'];

interface Props {
  seasons: Season[];
  selectedId: number;
  onSelect: (seasonId: number) => void;
}

/** "Season 1 ▾": switches History and Stats between seasons (PLAN.md 8.4, 8.5). Core: every game has seasons. */
export function SeasonPicker({ seasons, selectedId, onSelect }: Props) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<boolean>(false);
  const selected = seasons.find((s) => s.id === selectedId);
  const canSwitch = seasons.length > 1;

  return (
    <>
      <Pressable
        accessibilityRole={canSwitch ? 'button' : 'text'}
        accessibilityLabel={canSwitch ? `${selected?.name ?? 'Season'}, switch season` : selected?.name}
        disabled={!canSwitch}
        onPress={() => setOpen(true)}
        style={styles.trigger}>
        <Text variant="label" muted>
          {selected?.name ?? 'Season'}
          {selected && !selected.current ? ' (ended)' : ''}
        </Text>
        {canSwitch && <ChevronDown size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />}
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setOpen(false)} accessibilityLabel="Close season picker">
          <View style={[styles.sheet, { marginTop: insets.top + 96 }]}>
            {seasons.map((s, i) => (
              <Pressable
                key={s.id}
                accessibilityRole="button"
                onPress={() => {
                  onSelect(s.id);
                  setOpen(false);
                }}
                style={[styles.option, i > 0 && styles.divider]}>
                <View style={styles.flex}>
                  <Text>{s.name}</Text>
                  <Text variant="small" muted>
                    {s.current ? 'Current' : 'Ended'}
                  </Text>
                </View>
                {s.id === selectedId && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: space.touch },
  scrim: { flex: 1, backgroundColor: colors.scrim, paddingHorizontal: space.edge },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1 },
});
