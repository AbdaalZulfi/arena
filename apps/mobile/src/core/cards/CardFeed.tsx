import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { type Card, useCardFeed, useCards } from '@/src/core/cards/api';
import { CardViewer } from '@/src/core/cards/CardViewer';
import { PowerCardLite } from '@/src/core/cards/PowerCard';
import { space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * The cards played in one match (owner 2026-12-18: in the match's history, not on the tournament's
 * overview), game by game, for everyone: the card and what it did, never a hero a blind card took. Tap a
 * card to see it big. Nothing when none were played. head: the wins the match started with, so a final
 * that began 1–0 calls its first game game 2. game: only that game's cards, without the game's name over
 * them (someone watching the match as it's played, owner 2026-12-19): each card the moment it's played, also
 * one still waiting for its answer.
 */
export function MatchCardPlays({ leagueId, tournamentId, seriesId, head = 0, game }: { leagueId: number; tournamentId: number; seriesId: number; head?: number; game?: number }) {
  const feed = useCardFeed(leagueId, tournamentId);
  const deck = useCards(leagueId);
  const [open, setOpen] = useState<Card | null>(null);
  // The feed is newest first; a match reads oldest first.
  const plays = (feed.data ?? []).filter((p) => p.seriesId === seriesId && (game === undefined || p.game === game)).reverse();
  if (plays.length === 0 || !deck.data) return null;
  return (
    <View style={styles.box}>
      <Text variant="label" muted>Cards played</Text>
      {plays.map((p, i) => {
        const card = deck.data.find((c) => c.key === p.key);
        if (!card) return null;
        const newGame = game === undefined && (i === 0 || plays[i - 1]!.game !== p.game);
        return (
          <View key={p.id}>
            {newGame && <Text variant="small" muted style={styles.game}>{p.game == null ? 'Before the match' : `Game ${head + p.game}`}</Text>}
            <Pressable accessibilityRole="button" accessibilityLabel={`${p.name}. ${p.summary ?? ''}`} onPress={() => setOpen(card)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
              <PowerCardLite card={card} width={34} />
              <View style={styles.words}>
                <Text variant="label" numberOfLines={1}>{p.name}{AFTER[p.state] ?? ''}</Text>
                {p.summary && <Text variant="small" muted>{p.summary}</Text>}
              </View>
            </Pressable>
          </View>
        );
      })}
      <CardViewer card={open} onClose={() => setOpen(null)} />
    </View>
  );
}

/** What became of a card, after its name; nothing for one that went through. */
const AFTER: Record<string, string> = { blocked: ', stopped by a Ward', cancelled: ', answered', pending: ', waiting for an answer', choosing: ', choosing' };

const styles = StyleSheet.create({
  box: { gap: space.sm },
  game: { marginTop: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: space.touch },
  words: { flex: 1, gap: 2 },
  pressed: { opacity: 0.8 },
});
