import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { Scale, X } from 'lucide-react-native';
import { useCallback, useEffect, useState, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Tonight } from '@/src/games/mlbb/wheel/useTonight';
import { colors, iconSize, iconStroke, radius, roleLine, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';
import { useSheetSide } from '@/src/ui/Sheet';
import { useSheetBack } from '@/src/ui/back';
import { Toggle } from '@/src/ui/Toggle';

/** React Native Web ignores trackColor.true and needs its own props for the on state. */

export interface SetupPlayer {
  id: number;
  name: string;
}

export interface SetupRole {
  id: number;
  name: string;
  color?: string | null;
  icon?: string | null;
}

interface Props {
  ref: Ref<BottomSheetModal>;
  players: SetupPlayer[];
  roles: SetupRole[];
  tonight: Tonight;
  onDone: (next: Tonight) => void;
}

/**
 * "Spin setup" (PLAN.md 8.1.1): toggle who's playing and which roles are on the wheel tonight.
 * Changes apply on Done. Done needs at least two players and one role.
 */
export function SpinSetupSheet({ ref, players, roles, tonight, onDone }: Props) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<Tonight>(tonight);
  useEffect(() => setDraft(tonight), [tonight]);

  const toggle = (list: 'offPlayers' | 'offRoles', id: number, on: boolean) =>
    setDraft((d) => ({ ...d, [list]: on ? d[list].filter((x) => x !== id) : [...d[list], id] }));

  const playersOn = players.filter((p) => !draft.offPlayers.includes(p.id)).length;
  const rolesOn = roles.filter((r) => !draft.offRoles.includes(r.id)).length;
  const valid = playersOn >= 2 && rolesOn >= 1;

  const close = () => (ref && 'current' in ref ? ref.current?.dismiss() : undefined);
  const back = useSheetBack(close, { onDismiss: () => setDraft(tonight) });
  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.6} />
    ),
    [],
  );

  const side = useSheetSide();
  return (
    <BottomSheetModal
      style={side}
      ref={ref}
      snapPoints={['80%']}
      enableDynamicSizing={false}
      backdropComponent={backdrop}
      {...back}
      backgroundStyle={styles.sheet}
      handleIndicatorStyle={styles.handle}>
      <View style={styles.header}>
        <Text variant="heading" style={styles.flex}>
          Roll setup
        </Text>
        <IconButton icon={X} label="Close" onPress={close} />
      </View>
      <BottomSheetScrollView contentContainerStyle={styles.body}>
        <View style={styles.group}>
          <View style={styles.row}>
            <Scale size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />
            <View style={styles.flex}>
              <Text>Fair draw</Text>
              <Text variant="small" muted>
                Favours pairs who've met less.
              </Text>
            </View>
            <Toggle accessibilityLabel="Fair draw" value={draft.fair} onValueChange={(fair) => setDraft((d) => ({ ...d, fair }))} />
          </View>
        </View>

        <Text variant="label" muted>
          Players tonight
        </Text>
        <View style={styles.group}>
          {players.map((p, i) => (
            <View key={p.id} style={[styles.row, i > 0 && styles.divider]}>
              <Text style={styles.flex}>{p.name}</Text>
              <Toggle
                accessibilityLabel={`${p.name} playing tonight`}
                value={!draft.offPlayers.includes(p.id)}
                onValueChange={(on) => toggle('offPlayers', p.id, on)}
              />
            </View>
          ))}
        </View>

        <Text variant="label" muted>
          Roles tonight
        </Text>
        <View style={styles.group}>
          {roles.map((r, i) => {
            const Icon = roleIcon(r.icon);
            const line = roleLine(roleFill(r.name, r.color));
            return (
              <View key={r.id} style={[styles.row, i > 0 && styles.divider]}>
                <Icon size={iconSize.md} strokeWidth={iconStroke} color={line} />
                <Text style={styles.flex}>{r.name}</Text>
                <Toggle
                  accessibilityLabel={`${r.name} on the dice tonight`}
                  value={!draft.offRoles.includes(r.id)}
                  onValueChange={(on) => toggle('offRoles', r.id, on)}
                />
              </View>
            );
          })}
        </View>
      </BottomSheetScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>
        {!valid && (
          <Text variant="label" muted>
            Pick at least two players and one role.
          </Text>
        )}
        <Button
          title="Done"
          disabled={!valid}
          onPress={() => {
            onDone(draft);
            close();
          }}
        />
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderRadius: 0, borderTopLeftRadius: radius.surface, borderTopRightRadius: radius.surface },
  handle: { backgroundColor: colors.track },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.edge, paddingRight: space.sm },
  body: { paddingHorizontal: space.edge, paddingBottom: space.lg, gap: space.sm },
  group: {
    backgroundColor: colors.bg,
    borderRadius: radius.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: space.md,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  footer: { paddingHorizontal: space.edge, paddingTop: space.sm, gap: space.sm },
  flex: { flex: 1 },
});
