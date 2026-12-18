import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { useIsFocused } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCardActions, useCards, useSeriesCards } from '@/src/core/cards/api';
import { CardBack } from '@/src/core/cards/PowerCard';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

/**
 * What a card of yours asks you to choose, once it's through (owner 2026-12-18: you play the card first,
 * the other player answers or lets it pass, and only then you choose; each kind of choice has its own
 * sheet): one of their face-down heroes (Steal, Copycat, Sabotage), a role (Call the role), or one of the
 * card's own options (the spell cards: a battle spell). It opens by
 * itself when the card comes through; `ref.present()` opens it again. What it did shows on the match page.
 */
export function CardChoiceSheet({ ref, leagueId, seriesId, opponentName, optionIcon }: {
  ref: RefObject<BottomSheetModal | null>;
  leagueId: number;
  seriesId: number;
  opponentName: string;
  /** The picture beside one of a card's own options: the game module draws it (MLBB: a battle spell's icon). */
  optionIcon?: (option: string) => ReactNode;
}) {
  const deck = useCards(leagueId);
  const live = useSeriesCards(leagueId, seriesId, true);
  const actions = useCardActions(leagueId);
  const focused = useIsFocused();
  const [hero, setHero] = useState<number | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [option, setOption] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const state = live.data;
  const mine = state?.myPlay ?? null;
  const asking = mine?.state === 'choosing' ? mine : null;
  const card = asking ? (deck.data?.find((c) => c.id === asking.cardId) ?? null) : null;
  const askingId = asking && card ? asking.playId : null;
  const opened = useRef<number | null>(null);
  useEffect(() => {
    if (askingId === null || !focused || opened.current === askingId) return;
    opened.current = askingId;
    setHero(null);
    setRole(null);
    setOption(null);
    setError(null);
    ref.current?.present();
  }, [askingId, focused, ref]);

  const kind = card?.play.choose === 'their_hero' ? 'hero' : card?.play.choose === 'role' ? 'role' : card?.play.choose === 'option' ? 'option' : null;
  const options = (asking && state?.mine.find((c) => c.cardId === asking.cardId)?.options) || [];
  const ready = (kind === 'hero' && hero != null) || (kind === 'role' && role != null) || (kind === 'option' && option != null);
  const go = async () => {
    if (!asking || !ready) return;
    setBusy(true);
    setError(null);
    try {
      await actions.choose({ playId: asking.playId, position: kind === 'hero' ? hero : null, role: kind === 'role' ? role : null, option: kind === 'option' ? option : null });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      ref.current?.dismiss();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet ref={ref} title={card?.name ?? 'Choose'} footer={<Button title={card?.name ?? 'Choose'} disabled={!ready} busy={busy} onPress={() => void go()} />}>
      {kind === 'hero' && state && (
        <>
          <Text muted>{`Pick one of ${opponentName}'s heroes.`}</Text>
          <View style={styles.backs}>
            {Array.from({ length: state.opponentUnpicked }, (_, i) => i + 1).map((n) => (
              <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: hero === n }} accessibilityLabel={`Hero ${n}, face down`}
                onPress={() => {
                  setHero(n);
                  Haptics.selectionAsync().catch(() => undefined);
                }}
                style={[styles.back, hero === n && styles.backOn]}>
                <CardBack width={76} />
              </Pressable>
            ))}
          </View>
        </>
      )}
      {kind === 'role' && state && (
        <>
          <Text muted>Choose the role.</Text>
          {state.roles.map((r) => (
            <Pressable key={r} accessibilityRole="radio" accessibilityState={{ checked: role === r }} accessibilityLabel={r}
              onPress={() => {
                setRole(r);
                Haptics.selectionAsync().catch(() => undefined);
              }}
              style={({ pressed }) => [styles.row, role === r && styles.rowOn, pressed && styles.pressed]}>
              <Text variant="subheading" style={styles.flex}>{r}</Text>
              {role === r && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
            </Pressable>
          ))}
        </>
      )}
      {kind === 'option' && (
        // One a line, each with its picture; the sheet scrolls (owner 2026-12-18).
        <View accessibilityRole="radiogroup">
          {options.map((o) => (
            <Pressable key={o} accessibilityRole="radio" accessibilityState={{ checked: option === o }} accessibilityLabel={o}
              onPress={() => {
                setOption(o);
                Haptics.selectionAsync().catch(() => undefined);
              }}
              style={({ pressed }) => [styles.row, styles.option, option === o && styles.rowOn, pressed && styles.pressed]}>
              {optionIcon?.(o)}
              <Text variant="subheading" numberOfLines={1} style={styles.flex}>{o}</Text>
              {option === o && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
            </Pressable>
          ))}
        </View>
      )}
      {error && <Text color={colors.danger}>{error}</Text>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  backs: { flexDirection: 'row', justifyContent: 'center', gap: space.md, paddingVertical: space.sm },
  back: { padding: 4, borderRadius: 8, borderWidth: 2, borderColor: 'transparent' },
  backOn: { borderColor: colors.accent },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: space.md, borderRadius: radius.control, borderWidth: 1, borderColor: 'transparent' },
  rowOn: { borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  option: { gap: space.md, minHeight: 56 },
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
});
