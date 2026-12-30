import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { useIsFocused } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { type Card, useCardActions, useCards, useSeriesCards } from '@/src/core/cards/api';
import { CardBack } from '@/src/core/cards/PowerCard';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';
import { Wheel } from '@/src/ui/Wheel';

/**
 * What a card declares as you play it (owner 2026-12-30: you declare, your opponent sees it and answers,
 * and then it does what you declared; nothing is asked afterwards): a role (Call the role, Shutdown) or one
 * of the card's own options (the spell cards: a battle spell). Or, never shown to them, a hero of your own
 * hand (Keep). The button plays the card with it.
 */
export function DeclareSheet({ ref, leagueId, seriesId, card, roles, ownHeroes, optionIcon, onPlayed }: {
  ref: RefObject<BottomSheetModal | null>;
  leagueId: number;
  seriesId: number;
  /** The card being played; null while none is. */
  card: Card | null;
  /** The roles Call the role can declare. */
  roles: string[];
  /** Your hand, for a card that keeps one of it: the game module names them. */
  ownHeroes?: { id: number; name: string }[];
  optionIcon?: (option: string) => ReactNode;
  /** state: applied or blocked, it's done; pending, it waits for their answer. */
  onPlayed: (card: Card, line: string, state: string) => void;
}) {
  const actions = useCardActions(leagueId);
  const [role, setRole] = useState<string | null>(null);
  const [option, setOption] = useState<string | null>(null);
  const [own, setOwn] = useState<number | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const cardId = card?.id ?? null;
  useEffect(() => {
    setRole(null);
    setOption(null);
    setOwn(null);
    setError(null);
  }, [cardId]);
  const kind = card?.play.choose === 'role' ? 'role' : card?.play.choose === 'option' ? 'option' : card?.play.choose === 'own_hero' ? 'own' : null;
  const ready = (kind === 'role' && role != null) || (kind === 'option' && option != null) || (kind === 'own' && own != null);
  const go = async () => {
    if (!card || !ready) return;
    setBusy(true);
    setError(null);
    try {
      const r = await actions.play({ seriesId, key: card.key, role: kind === 'role' ? role : null, option: kind === 'option' ? option : null, heroId: kind === 'own' ? own : null });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      ref.current?.dismiss();
      onPlayed(card, r.summary ?? '', r.state);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // The same button while nothing about it changes (see CardChoiceSheet).
  const send = useRef(go);
  send.current = go;
  // "Declare" is for what the other player sees; a hero of your own hand is only chosen.
  const verb = kind === 'own' ? 'Play' : 'Declare';
  const footer = useMemo(() => <Button title={verb} disabled={!ready} busy={busy} onPress={() => void send.current()} />, [verb, ready, busy]);
  return (
    <Sheet ref={ref} title={card?.name ?? 'Declare'} fixed={kind === 'option'} footer={footer}>
      {kind === 'role' && (
        <>
          <Text muted>Declare the role.</Text>
          {roles.map((r) => (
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
      {kind === 'own' && (
        <>
          <Text muted>Keep which hero?</Text>
          {(ownHeroes ?? []).map((h) => (
            <Pressable key={h.id} accessibilityRole="radio" accessibilityState={{ checked: own === h.id }} accessibilityLabel={h.name}
              onPress={() => {
                setOwn(h.id);
                Haptics.selectionAsync().catch(() => undefined);
              }}
              style={({ pressed }) => [styles.row, own === h.id && styles.rowOn, pressed && styles.pressed]}>
              <Text variant="subheading" style={styles.flex}>{h.name}</Text>
              {own === h.id && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
            </Pressable>
          ))}
        </>
      )}
      {kind === 'option' && card && (
        <Wheel key={card.id} items={card.play.options ?? []} value={option} onChange={setOption}
          render={(o) => (
            <View style={styles.option}>
              {optionIcon?.(o)}
              <Text numberOfLines={1} style={styles.optionName}>{o}</Text>
            </View>
          )} />
      )}
      {error && <Text color={colors.danger}>{error}</Text>}
    </Sheet>
  );
}

/**
 * What a card of yours asks you to point at once it's through: one of their face-down heroes (Steal,
 * Copycat, Sabotage, Gauntlet). A card that declares a role or a battle spell does so as it's played
 * (DeclareSheet), and a card bounced back comes back as declared, so nothing else is asked here; the role
 * and option rows stay for a play left waiting from before that change. It opens by itself when the card
 * comes through; `ref.present()` opens it again. What it did shows on the match page.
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
  // The card that asks: yours, or the one your Mirror bounced back, which is now yours to choose for.
  const card = asking ? (deck.data?.find((c) => c.id === (asking.choiceCardId ?? asking.cardId)) ?? null) : null;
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

  // The same button while nothing about it changes: a new one each render would be taken down and put up
  // again by the sheet (its footer is a component), also on every row the wheel passes.
  const send = useRef(go);
  send.current = go;
  const name = card?.name ?? 'Choose';
  const footer = useMemo(() => <Button title={name} disabled={!ready} busy={busy} onPress={() => void send.current()} />, [name, ready, busy]);

  return (
    <Sheet ref={ref} title={name} fixed={kind === 'option'} footer={footer}>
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
      {kind === 'option' && asking && (
        // A wheel, as a phone's own picker (owner 2026-12-18): a small sheet, scroll to the one you mean.
        <Wheel key={asking.playId} items={card?.play.options ?? []} value={option} onChange={setOption}
          render={(o) => (
            <View style={styles.option}>
              {optionIcon?.(o)}
              <Text numberOfLines={1} style={styles.optionName}>{o}</Text>
            </View>
          )} />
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
  // Centred in the drum's row, as a picker's rows are.
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  optionName: { fontFamily: fonts.bold, fontSize: 21, lineHeight: 26, color: colors.text },
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
});
