import { ChevronDown, Check } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Mark } from '@/src/ui/Mark';
import { Text } from '@/src/ui/Text';

/**
 * Slim header: the Arena mark and the league name. With more than one league the name opens a
 * switcher. No sync dot, no account chip (PLAN.md 8).
 */
export function Header() {
  const insets = useSafeAreaInsets();
  const { leagues, current, select } = useLeague();
  const [open, setOpen] = useState<boolean>(false);
  const canSwitch = leagues.length > 1;

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.sm }]}>
      <Mark size={24} />
      <Pressable
        accessibilityRole={canSwitch ? 'button' : 'text'}
        accessibilityLabel={canSwitch ? `League ${current?.name ?? ''}, switch league` : current?.name}
        disabled={!canSwitch}
        onPress={() => setOpen(true)}
        style={styles.league}>
        <Text variant="subheading">{current?.name ?? 'Arena'}</Text>
        {canSwitch && <ChevronDown size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />}
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setOpen(false)} accessibilityLabel="Close league switcher">
          <View style={[styles.sheet, { marginTop: insets.top + 56 }]}>
            {leagues.map((l, i) => (
              <Pressable
                key={l.id}
                accessibilityRole="button"
                onPress={() => {
                  select(l.id);
                  setOpen(false);
                }}
                style={[styles.option, i > 0 && styles.divider]}>
                <Text style={styles.flex}>{l.name}</Text>
                {l.id === current?.id && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.edge,
    paddingBottom: space.sm,
    backgroundColor: colors.bg,
  },
  league: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: space.touch },
  scrim: { flex: 1, backgroundColor: colors.scrim, paddingHorizontal: space.edge },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1 },
});
