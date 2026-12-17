import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCards } from '@/src/core/cards/api';
import { CardSheet } from '@/src/core/cards/CardsScreen';
import { PowerCard } from '@/src/core/cards/PowerCard';
import { space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * The power card a tournament is played for, besides its title (PLAN.md 3.9): the card small, "On the
 * line" and its name; tap to read it big. Nothing when no card is on the line this time.
 */
export function OnTheLine({ leagueId, cardId }: { leagueId: number; cardId: number | null | undefined }) {
  const deck = useCards(leagueId);
  const sheet = useRef<BottomSheetModal>(null);
  const card = cardId == null ? null : (deck.data?.find((c) => c.id === cardId) ?? null);
  if (!card) return null;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`On the line: ${card.name}. Read the card`} onPress={() => sheet.current?.present()}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <PowerCard card={card} width={44} />
        <View style={styles.words}>
          <Text variant="small" muted>On the line</Text>
          <Text variant="subheading" numberOfLines={1}>{card.name}</Text>
        </View>
      </Pressable>
      <CardSheet sheetRef={sheet} card={card} />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, alignSelf: 'flex-start', minHeight: space.touch },
  words: { gap: 2 },
  pressed: { opacity: 0.8 },
});

