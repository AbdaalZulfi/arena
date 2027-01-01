import { Ticket } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useCards, type Card, type Pack } from '@/src/core/cards/api';
import { ScratchPack } from '@/src/core/cards/ScratchPack';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { colors, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Chip } from '@/src/ui/Chip';
import { Text } from '@/src/ui/Text';

type Inside = 'rare' | 'legendary';
const CHOICES: { label: string; inside: Inside | null }[] = [{ label: 'Surprise', inside: null }, { label: 'Rare', inside: 'rare' }, { label: 'Legendary', inside: 'legendary' }];
// Kept while the app runs: the sheet drops its content when it closes.
let last: Inside | null = null;

/**
 * The admin's place to scratch a pack (Settings, Version; owner 2027-01-01: "give me a couple of cards in
 * production to scratch"): any card, rare or legendary, as often as he likes. It is the real pack page, but it
 * asks nothing of the server: nobody gets a card, and there is nothing to take back.
 */
export function PackTrial() {
  const { current } = useLeague();
  const deck = useCards(current?.id ?? null);
  const [inside, setInside] = useState<Inside | null>(last);
  const [open, setOpen] = useState<{ pack: Pack; card: Card; rarity: Inside } | null>(null);
  const draw = () => {
    const cards = deck.data ?? [], card = cards[Math.floor(Math.random() * cards.length)];
    if (!card) return;
    const now = new Date();
    setOpen({
      card, rarity: inside ?? (Math.random() < 0.5 ? 'rare' : 'legendary'),
      pack: { id: -now.getTime(), tournamentId: 0, title: card.title, card: { id: card.id, key: card.key, name: card.name, kind: card.kind }, createdAt: now.toISOString(), openedAt: null, won: null, rarity: null },
    });
  };
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ticket size={20} strokeWidth={1.75} color={colors.textMuted} />
        <Text style={styles.flex}>Scratch a pack</Text>
        <Text variant="small" muted>Only a test</Text>
      </View>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Inside">
        <Text variant="label" muted>Inside</Text>
        <View style={styles.chips}>{CHOICES.map((o) => <Chip key={o.label} label={o.label} on={inside === o.inside} onPress={() => { last = o.inside; setInside(o.inside); }} />)}</View>
      </View>
      <Button title="Get a pack" disabled={!deck.data?.length} onPress={draw} />
      {open && <ScratchPack key={open.pack.id} leagueId={0} pack={open.pack} card={open.card} trial={open.rarity} onAgain={draw} onClose={() => setOpen(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, padding: space.lg, gap: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  row: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
