import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { usePickStake, type Tournament } from '@/src/core/tournaments/api';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

/**
 * A Challenge waiting for its second title: its holder picks which of the challenger's titles they play for, in a
 * bottom sheet. `children` is what opens it: the card's action on Events, a button on the tournament's page.
 */
export function StakePick({ tournament: t, leagueId, nameOf, children }: {
  tournament: Tournament;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  children: (open: () => void) => ReactNode;
}) {
  const sheet = useRef<BottomSheetModal>(null);
  const pick = usePickStake(leagueId);
  const [titleId, setTitleId] = useState<number | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    if (titleId === null) return;
    setBusy(true);
    setError(null);
    const failed = await pick(t.id, titleId);
    setBusy(false);
    if (failed) {
      setError(failed);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    sheet.current?.dismiss();
  };

  return (
    <>
      {children(() => sheet.current?.present())}
      <Sheet ref={sheet} title={`${nameOf(t.stake?.challengerId)}'s titles`}
        onDismiss={() => {
          setTitleId(null);
          setError(null);
        }}
        footer={<Button title="Pick" disabled={titleId === null} busy={busy} onPress={() => void go()} />}>
        {(t.stake?.choices ?? []).map((c) => (
          <Pressable key={c.titleId} accessibilityRole="radio" accessibilityState={{ checked: titleId === c.titleId }} accessibilityLabel={c.title}
            onPress={() => {
              setTitleId(c.titleId);
              Haptics.selectionAsync().catch(() => undefined);
            }}
            style={({ pressed }) => [styles.row, titleId === c.titleId && styles.rowOn, pressed && styles.pressed]}>
            <Text variant="subheading" style={styles.flex}>{c.title}</Text>
            {titleId === c.titleId && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
          </Pressable>
        ))}
        {error && <Text color={colors.danger}>{error}</Text>}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: space.md, borderRadius: radius.control, borderWidth: 1, borderColor: 'transparent' },
  rowOn: { borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
});
