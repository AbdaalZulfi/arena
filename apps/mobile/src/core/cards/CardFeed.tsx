import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { type Card, useCardFeed, useCards } from '@/src/core/cards/api';
import { CardStage, CardViewer } from '@/src/core/cards/CardViewer';
import { copyOf, PowerCardLite } from '@/src/core/cards/PowerCard';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * The cards played in one match (owner 2026-12-18: in the match's history, not on the tournament's
 * overview), game by game, for everyone: the card and what it did, never a hero a blind card took. Tap a
 * card to see it big. Nothing when none were played. head: the wins the match started with, so a final
 * that began 1–0 calls its first game game 2. game: only that game's cards, without the game's name over
 * them (someone watching the match as it's played, owner 2026-12-19): each card the moment it's played, also
 * one still waiting for its answer. A card played while you watch also lands full screen, as it does for
 * the two players ("for a spectator, it didn't show properly, like a proper coming on top"), and again,
 * broken, when it's stopped; the cards already played when you arrived stay in the list. For a watcher
 * it has no button, is as big as the screen allows, and goes away by itself after five seconds.
 */
export function MatchCardPlays({ leagueId, tournamentId, seriesId, head = 0, game, log }: {
  leagueId: number;
  tournamentId: number;
  seriesId: number;
  head?: number;
  game?: number;
  /** A small log for a corner of the watch page on big screens (owner 2026-12-19: "it's just logs", not a block under the match): the newest first, the last few only. */
  log?: boolean;
}) {
  const feed = useCardFeed(leagueId, tournamentId);
  const deck = useCards(leagueId);
  const [open, setOpen] = useState<Card | null>(null);
  // The feed is newest first; a match reads oldest first.
  const plays = (feed.data ?? []).filter((p) => p.seriesId === seriesId && (game === undefined || p.game === game)).reverse();
  // Watching: what each play had come to when you last looked, so only news lands.
  const known = useRef<Map<number, string> | null>(null);
  // What's waiting to land, in the order it happened: an answer first, then the card it stopped.
  const [queue, setQueue] = useState<{ id: number; card: Card; line: string | undefined; broken: boolean }[]>([]);
  const landing = queue[0] ?? null;
  const next = () => setQueue((q) => q.slice(1));
  const watching = game !== undefined;
  useEffect(() => {
    // Only what the server has said since this page opened counts as "already there": what the phone
    // remembers from before can be short, and the rest would land as if it had just been played.
    if (!watching || !feed.data || !deck.data || !feed.isFetchedAfterMount) return;
    const now = feed.data.filter((p) => p.seriesId === seriesId);
    if (known.current === null) {
      known.current = new Map(now.map((p) => [p.id, p.state]));
      return;
    }
    const played: typeof queue = [];
    const stopped: typeof queue = [];
    // Oldest first.
    for (const p of [...now].reverse()) {
      const before = known.current.get(p.id);
      if (before === p.state) continue;
      known.current.set(p.id, p.state);
      const broken = p.state === 'blocked' || p.state === 'cancelled';
      const found = deck.data.find((c) => c.key === p.key);
      if (!found) continue;
      const card = copyOf(found, p.rarity);
      // A card you already saw land, now stopped: it lands again, broken, after whatever stopped it.
      if (before !== undefined) {
        if (broken) stopped.push({ id: p.id, card, line: p.summary ?? undefined, broken: true });
      } else played.push({ id: p.id, card, line: p.summary ?? undefined, broken });
    }
    if (played.length + stopped.length > 0) setQueue((q) => [...q, ...played, ...stopped]);
  }, [watching, feed.data, feed.isFetchedAfterMount, deck.data, seriesId]);
  // Nothing for a watcher to press (owner 2026-12-19): the card goes away by itself.
  useEffect(() => {
    if (!landing) return;
    const t = setTimeout(next, 5000);
    return () => clearTimeout(t);
    // One timer a card: the next one starts its own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landing?.id, landing?.broken]);
  if (plays.length === 0 || !deck.data) return null;
  const rows = log ? [...plays].reverse().slice(0, 6) : plays;
  return (
    <View style={log ? styles.log : styles.box}>
      <Text variant={log ? 'small' : 'label'} muted>Cards played</Text>
      {rows.map((p, i) => {
        const found = deck.data.find((c) => c.key === p.key);
        if (!found) return null;
        const card = copyOf(found, p.rarity);
        const newGame = game === undefined && (i === 0 || plays[i - 1]!.game !== p.game);
        return (
          <View key={p.id}>
            {newGame && <Text variant="small" muted style={styles.game}>{p.game == null ? 'Before the match' : `Game ${head + p.game}`}</Text>}
            <Pressable accessibilityRole="button" accessibilityLabel={`${p.name}. ${p.summary ?? ''}`} onPress={() => setOpen(card)}
              style={({ pressed }) => [styles.row, log && styles.logRow, pressed && styles.pressed]}>
              <PowerCardLite card={card} width={log ? 26 : 34} />
              <View style={styles.words}>
                <Text variant={log ? 'small' : 'label'} numberOfLines={1} style={log ? styles.logName : undefined}>{p.name}{AFTER[p.state] ?? ''}</Text>
                {p.summary && <Text variant="small" muted numberOfLines={log ? 2 : undefined}>{p.summary}</Text>}
              </View>
            </Pressable>
          </View>
        );
      })}
      <CardViewer card={open} onClose={() => setOpen(null)} />
      <Modal visible={!!landing} transparent animationType="fade" statusBarTranslucent onRequestClose={next}>
        <GestureHandlerRootView style={styles.stage}>
          {landing && (
            <CardStage key={`${landing.id}-${landing.broken}`} card={landing.card} onClose={next} title={landing.broken ? 'Stopped' : 'Card played'}
              line={landing.line} broken={landing.broken} big />
          )}
        </GestureHandlerRootView>
      </Modal>
    </View>
  );
}

/** What became of a card, after its name; nothing for one that went through. */
const AFTER: Record<string, string> = { blocked: ', stopped by a Ward', cancelled: ', answered', pending: ', waiting for an answer', choosing: ', choosing' };

const styles = StyleSheet.create({
  stage: { flex: 1, backgroundColor: '#05070D' },
  box: { gap: space.sm },
  log: { gap: space.xs, padding: space.md, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  logRow: { minHeight: 0, gap: space.sm, alignItems: 'flex-start', paddingVertical: 4 },
  logName: { fontFamily: fonts.bold },
  game: { marginTop: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: space.touch },
  words: { flex: 1, gap: 2 },
  pressed: { opacity: 0.8 },
});
