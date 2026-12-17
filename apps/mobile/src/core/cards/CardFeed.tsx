import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { type Card, useCardFeed, useCards } from '@/src/core/cards/api';
import { CardViewer } from '@/src/core/cards/CardViewer';
import { PowerCard } from '@/src/core/cards/PowerCard';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * Cards played this tournament (PLAN.md 3.9), newest first, for everyone: the card and what it did, never
 * a hero a blind card took. Tap a card to see it big. Nothing when none have been played.
 */
export function CardFeed({ leagueId, tournamentId }: { leagueId: number; tournamentId: number }) {
  const feed = useCardFeed(leagueId, tournamentId);
  const deck = useCards(leagueId);
  const [open, setOpen] = useState<Card | null>(null);
  const plays = feed.data ?? [];
  if (plays.length === 0 || !deck.data) return null;
  return (
    <View style={styles.box}>
      <Text fixed style={styles.head}>Cards played</Text>
      {plays.map((p) => {
        const card = deck.data.find((c) => c.key === p.key);
        if (!card) return null;
        return (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name}. ${p.summary ?? ''}`} onPress={() => setOpen(card)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <PowerCard card={card} width={34} />
            <View style={styles.words}>
              <Text variant="label" numberOfLines={1}>{p.name}{p.state === 'blocked' ? ', stopped by a Ward' : p.state === 'cancelled' ? ', answered' : ''}</Text>
              {p.summary && <Text variant="small" muted>{p.summary}</Text>}
            </View>
          </Pressable>
        );
      })}
      <CardViewer card={open} onClose={() => setOpen(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  head: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, letterSpacing: 0.5, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: space.touch },
  words: { flex: 1, gap: 2 },
  pressed: { opacity: 0.8 },
});
