import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState, type RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCardActions, useCardChoices, useCards, useMyCards, type Card } from '@/src/core/cards/api';
import { copyOf, PowerCardLite } from '@/src/core/cards/PowerCard';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { gameModules } from '@/src/games/registry';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Sheet } from '@/src/ui/Sheet';
import { useToast } from '@/src/ui/Toast';
import { Text } from '@/src/ui/Text';

/**
 * Using a card that's used, not played on a game (its play.timing is outside): Challenge from My power
 * cards, Unbroken from your cards in a match. The
 * card's own question, its choices from the server (a card, a player's title…), or why not now. Pick one;
 * the footer button says what it does. A card played somewhere (a Challenge) opens there.
 */
export function UseCardSheet({ ref, card }: { ref: RefObject<BottomSheetModal | null>; card: Card | null }) {
  const router = useRouter();
  const toast = useToast();
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const core = useLeagueCore(leagueId);
  const deck = useCards(leagueId);
  const mine = useMyCards(leagueId);
  const Avatar = current?.gameId ? gameModules[current.gameId]?.ProfileAvatar : undefined;
  const nameOf = (id: number) => core.data?.members.find((m) => m.userId === id)?.name ?? 'A player';
  const choices = useCardChoices(leagueId, card?.key ?? null);
  const actions = useCardActions(leagueId);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const list = choices.data?.choices ?? [];
  const reason = choices.data?.reason ?? null;
  const choice = list.find((c) => c.id === picked) ?? null;

  const go = async () => {
    if (!card || !choice) return;
    setBusy(true);
    try {
      const r = await actions.use({ key: card.key, choiceId: choice.id });
      ref.current?.dismiss();
      toast.show({ message: r.message });
      if (r.tournamentId != null) router.push(`/tournaments/${r.tournamentId}`);
    } catch (e) {
      toast.show({ message: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet ref={ref} title={choices.data?.prompt ?? card?.play.prompt ?? card?.name ?? ''} onDismiss={() => setPicked(null)}>
      {(reason || list.length === 0) && <Text muted>{reason ?? (choices.isPending ? 'Loading…' : 'Nothing to use it on yet.')}</Text>}
      {!reason &&
        list.map((c) => {
          const on = picked === c.id;
          const shown = c.cardKey ? deck.data?.find((d) => d.key === c.cardKey) : undefined;
          return (
            <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ selected: on }}
              accessibilityLabel={c.userId != null ? `${c.label}, ${nameOf(c.userId)}` : c.label} onPress={() => setPicked(c.id)}
              style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && styles.pressed]}>
              {shown ? <PowerCardLite card={copyOf(shown, mine.data?.find((m) => m.cardId === shown.id)?.rarity)} width={34} /> : null}
              {c.userId != null && Avatar && leagueId ? <Avatar leagueId={leagueId} userId={c.userId} name={nameOf(c.userId)} size={40} /> : null}
              <View style={styles.flex}>
                <Text variant="subheading" numberOfLines={1}>{c.label}</Text>
                {c.userId != null && <Text variant="small" muted numberOfLines={1}>{nameOf(c.userId)}</Text>}
              </View>
              {on && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
            </Pressable>
          );
        })}
      {!reason && list.length > 0 && (
        <Button title='Use' onPress={() => void go()} busy={busy} disabled={!choice} />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.sm, borderRadius: radius.control, borderWidth: 1, borderColor: 'transparent' },
  rowOn: { borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  pressed: { opacity: 0.85 },
  flex: { flex: 1 },
});
