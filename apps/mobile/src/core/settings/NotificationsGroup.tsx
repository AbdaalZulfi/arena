import { Bell } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { pushState, turnOff, turnOn } from '@/src/core/push/push';
import type { PushState } from '@/src/core/push/config';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Group, Row } from '@/src/ui/List';
import { Text } from '@/src/ui/Text';
import { Toggle } from '@/src/ui/Toggle';

const NOTE: Record<PushState, string | null> = {
  on: null,
  off: null,
  blocked: 'Blocked in your phone settings. Allow Arena there.',
  install: 'Add Arena to your Home Screen to get them.',
  unsupported: 'Not available in this version of the app.',
};

/**
 * One switch for push (PLAN.md 3.10): new tournaments, your turn to pick, the champion. Turning it on
 * asks the phone or browser for permission (it has to come from a tap).
 */
export function NotificationsGroup() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const refresh = useCallback(() => {
    void pushState().then(setState);
  }, []);

  useEffect(() => {
    refresh();
    // Back from the phone's settings: show what changed there.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  const set = async (on: boolean) => {
    setBusy(true);
    setState(await (on ? turnOn() : turnOff()));
    setBusy(false);
  };

  if (state === null) return null;
  const usable = state === 'on' || state === 'off' || state === 'blocked';
  const note = NOTE[state];

  return (
    <Group small title="Notifications">
      <Row>
        <View style={[styles.inner, !usable && styles.dim]}>
          <View style={styles.icon}>
            <Bell size={iconSize.sm} strokeWidth={iconStroke} color={colors.text} />
          </View>
          <View style={styles.flex}>
            <Text>Push notifications</Text>
            <Text variant="small" muted numberOfLines={1}>
              {note ?? 'Tournaments, your turn to pick, champions.'}
            </Text>
          </View>
          <Toggle
            value={state === 'on'}
            disabled={!usable || busy}
            onValueChange={(on) => void set(on)}
            accessibilityLabel="Push notifications"
          />
        </View>
      </Row>
    </Group>
  );
}

const styles = StyleSheet.create({
  inner: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  dim: { opacity: 0.55 },
  icon: { width: 32, height: 32, borderRadius: radius.control, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
