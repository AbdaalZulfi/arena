import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCards } from '@/src/core/cards/api';
import { CardViewer } from '@/src/core/cards/CardViewer';
import { PowerCardLite } from '@/src/core/cards/PowerCard';
import { space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * A tournament's power-up (owner 2026-12-18): its title's card, small, with its name; tap to read it big.
 * Its champion scratches a pack for it. Never says whether anyone holds it. Nothing for a title without one.
 */
export function OnTheLine({ leagueId, titleId, finished }: { leagueId: number; titleId: number; finished?: boolean }) {
  const deck = useCards(leagueId);
  const [open, setOpen] = useState<boolean>(false);
  const card = deck.data?.find((c) => c.titleId === titleId) ?? null;
  if (!card) return null;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Power-up: ${card.name}. The champion scratches a pack for it. Read the card`} onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <PowerCardLite card={card} width={44} />
        <View style={styles.words}>
          <Text variant="small" muted>Power-up</Text>
          <Text variant="subheading" numberOfLines={1}>{card.name}</Text>
          {!finished && <Text variant="small" muted>The champion scratches a pack for it</Text>}
        </View>
      </Pressable>
      <CardViewer card={open ? card : null} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, alignSelf: 'flex-start', minHeight: space.touch },
  words: { gap: 2 },
  pressed: { opacity: 0.8 },
});

