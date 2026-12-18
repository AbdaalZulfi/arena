import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { useIsFocused } from 'expo-router';
import { Check, Layers } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { type Card, type SeriesCards, useBrowsing, useCardActions, useCards, useSeriesCards } from '@/src/core/cards/api';
import { useToast } from '@/src/ui/Toast';
import { CardStage, StageButtons } from '@/src/core/cards/CardViewer';
import { CardBack, PowerCardLite } from '@/src/core/cards/PowerCard';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

type Incoming = NonNullable<SeriesCards['incoming']>;

/** Cards played on you this session that you've seen land (answered or let go). */
const seen = new Set<number>();

/**
 * Power cards in a tournament match (PLAN.md 3.9; owner 2026-12-18): the cards button on the match page
 * (with how many you can play), your cards in a bottom sheet to play from, and every card your opponent
 * plays landing full screen (owner 2026-12-18: also one they play on themselves, so you always know).
 * A card played on you waits for you: Respond or Let it go when one of your cards can answer it, OK
 * otherwise, and it only acts once you've let it go. A card you played on them shows "Waiting for" until then. Only yours: nobody sees another player's cards until
 * they're played. `button` false: only the landing (the tournament's page, where there's no button).
 * `beside`: the button drawn to sit left of the page's main button (owner 2026-12-18: beside Lock in, as
 * spin again sits beside Face-off).
 */
export function MatchCards({ leagueId, seriesId, opponentName, button = true, beside }: { leagueId: number; seriesId: number; opponentName: string; button?: boolean; beside?: boolean }) {
  const deck = useCards(leagueId);
  const live = useSeriesCards(leagueId, seriesId, true);
  // The match page sits over the tournament's page, and both hold this: only the one in front shows a card.
  const focused = useIsFocused();
  const sheet = useRef<BottomSheetModal>(null);
  const [open, setOpen] = useState<boolean>(false);
  const [answering, setAnswering] = useState<Incoming | null>(null);
  const [landing, setLanding] = useState<{ card: Card; title: string; line: string } | null>(null);
  const [, setTick] = useState<number>(0);
  const actions = useCardActions(leagueId);
  const toast = useToast();
  const [letting, setLetting] = useState<boolean>(false);
  // Your card waiting for their answer: which one, so what it did can show when they let it go; and
  // whether you've put the waiting card away to look at the page.
  const waitedFor = useRef<number | null>(null);
  const [putAway, setPutAway] = useState<number | null>(null);
  const state = live.data;
  const byId = useMemo(() => new Map((deck.data ?? []).map((c) => [c.id, c])), [deck.data]);
  const shown = open || !!answering;
  // Closing a sheet that was never opened leaves it unable to open, so only close one that is up.
  const up = useRef<boolean>(false);
  useEffect(() => {
    if (shown === up.current) return;
    up.current = shown;
    if (shown) sheet.current?.present();
    else sheet.current?.dismiss();
  }, [shown]);
  // What your card did shows for a moment and goes by itself (owner 2026-12-18: no OK button after you play).
  useEffect(() => {
    if (!landing) return;
    const t = setTimeout(() => setLanding(null), 2600);
    return () => clearTimeout(t);
  }, [landing]);
  const mine = state?.myPlay ?? null;
  useEffect(() => {
    if (!mine) return;
    if (mine.state === 'pending') {
      waitedFor.current = mine.playId;
      return;
    }
    if (waitedFor.current !== mine.playId) return;
    waitedFor.current = null;
    // Let through: what it did. Answered instead: their card lands, and says so.
    const card = byId.get(mine.cardId);
    if (mine.state === 'applied' && card) setLanding({ card, title: `${opponentName} let it go`, line: mine.summary });
  }, [mine, byId, opponentName]);
  if (!state || !deck.data) return null;
  const ready = state.mine.filter((c) => c.ready).length;
  // A card waiting on you stays until you answer it or let it go.
  const incoming = focused && state.incoming ? state.incoming : null;
  const waiting = focused && mine?.state === 'pending' && putAway !== mine.playId ? mine : null;
  const waitingCard = waiting ? (byId.get(waiting.cardId) ?? null) : null;
  const incomingCard = incoming ? (byId.get(incoming.cardId) ?? null) : null;
  // A card of theirs you can't answer (played on themselves, or you've already played or locked in).
  const theirs = focused && !incoming && state.opponentPlay && !seen.has(state.opponentPlay.playId) ? state.opponentPlay : null;
  const theirCard = theirs ? (byId.get(theirs.cardId) ?? null) : null;
  const sawIt = (playId: number) => {
    seen.add(playId);
    setTick((t) => t + 1);
  };

  const letGo = async (i: Incoming) => {
    setLetting(true);
    try {
      await actions.letGo({ playId: i.playId });
      seen.add(i.playId);
    } catch (e) {
      toast.show({ message: (e as Error).message });
    } finally {
      setLetting(false);
    }
  };

  return (
    <>
      {button && state.mine.length > 0 && (
        <View>
          {beside ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Your power cards, ${ready} ready`} onPress={() => setOpen(true)}
              style={({ pressed }) => [styles.beside, pressed && styles.pressed]}>
              <Layers size={iconSize.md} strokeWidth={2.25} color={colors.text} />
            </Pressable>
          ) : (
            <IconButton icon={Layers} label={`Your power cards, ${ready} ready`} onPress={() => setOpen(true)} />
          )}
          {ready > 0 && (
            <View pointerEvents="none" style={styles.count}>
              <Text fixed style={styles.countText}>{ready}</Text>
            </View>
          )}
        </View>
      )}

      {/* A card played on you lands, full screen. */}
      <Modal visible={!!incoming && !!incomingCard && !shown} transparent animationType="fade" statusBarTranslucent onRequestClose={() => undefined}>
        <GestureHandlerRootView style={styles.root}>
          {incoming && incomingCard && (
            // No line under it and nothing to close it with (owner 2026-12-18): the card says what it does, and it waits for you.
            <CardStage key={incoming.playId} card={incomingCard} title={`${opponentName} played`}
              footer={
                <StageButtons actions={incoming.answerable.length > 0
                  ? [{ label: 'Respond', onPress: () => setAnswering(incoming) }, { label: 'Let it go', quiet: true, busy: letting, onPress: () => void letGo(incoming) }]
                  : [{ label: 'OK', busy: letting, onPress: () => void letGo(incoming) }]} />
              } />
          )}
        </GestureHandlerRootView>
      </Modal>

      {/* Your card on them, waiting for their answer: no button; put it away to look at the page. */}
      <Modal visible={!!waiting && !!waitingCard && !shown} transparent animationType="fade" statusBarTranslucent
        onRequestClose={() => {
          if (waiting) setPutAway(waiting.playId);
        }}>
        <GestureHandlerRootView style={styles.root}>
          {waiting && waitingCard && (
            <CardStage key={waiting.playId} card={waitingCard} onClose={() => setPutAway(waiting.playId)} title="You played" line={`Waiting for ${opponentName}.`} />
          )}
        </GestureHandlerRootView>
      </Modal>

      <Modal visible={!!theirs && !!theirCard && !shown && !landing} transparent animationType="fade" statusBarTranslucent
        onRequestClose={() => {
          if (theirs) sawIt(theirs.playId);
        }}>
        <GestureHandlerRootView style={styles.root}>
          {theirs && theirCard && (
            <CardStage key={theirs.playId} card={theirCard} onClose={() => sawIt(theirs.playId)} title={`${opponentName} played`}
              line={theirs.state === 'blocked' ? theirs.summary : undefined}
              footer={<StageButtons actions={[{ label: 'OK', onPress: () => sawIt(theirs.playId) }]} />} />
          )}
        </GestureHandlerRootView>
      </Modal>

      <CardsSheet ref={sheet} open={shown} leagueId={leagueId} seriesId={seriesId} state={state} byId={byId} opponentName={opponentName}
        answering={answering}
        onClosed={() => {
          up.current = false;
          setOpen(false);
          setAnswering(null);
        }}
        onDone={(card, line, waits) => {
          if (answering) seen.add(answering.playId);
          setOpen(false);
          setAnswering(null);
          // A card on them waits for their answer: the waiting card shows instead of what it did.
          if (!waits) setLanding({ card, title: 'You played', line });
        }} />

      {/* What your card did. */}
      <Modal visible={!!landing && focused} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setLanding(null)}>
        <GestureHandlerRootView style={styles.root}>
          {landing && (
            <CardStage card={landing.card} onClose={() => setLanding(null)} title={landing.title} line={landing.line} />
          )}
        </GestureHandlerRootView>
      </Modal>
    </>
  );
}

/** What you choose when you play the card (its play.choose): one of the opponent's face-down heroes, or a role. */
function needs(card: Card): 'hero' | 'role' | null {
  return card.play.choose === 'their_hero' ? 'hero' : card.play.choose === 'role' ? 'role' : null;
}

/**
 * Your cards in a bottom sheet (owner 2026-12-18: the dial you swiped was hard to use): one row a card,
 * the ones you can play first, the rest dimmed with why. Tap one, choose what it asks for under it, and
 * the button at the bottom plays it. When answering a card played on you, only the cards that can
 * answer it are lit.
 */
function CardsSheet({ ref, open, leagueId, seriesId, state, byId, opponentName, answering, onClosed, onDone }: {
  ref: RefObject<BottomSheetModal | null>;
  open: boolean;
  leagueId: number;
  seriesId: number;
  state: SeriesCards;
  byId: Map<number, Card>;
  opponentName: string;
  answering: Incoming | null;
  onClosed: () => void;
  onDone: (card: Card, line: string, waits: boolean) => void;
}) {
  const actions = useCardActions(leagueId);
  useBrowsing(leagueId, seriesId, open);
  const [key, setKey] = useState<string | null>(null);
  const [hero, setHero] = useState<number | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const cards = state.mine
    .map((c) => {
      const card = byId.get(c.cardId);
      if (!card) return null;
      if (!answering) return { card, ready: c.ready, reason: c.reason ?? null };
      const can = answering.answerable.includes(c.key);
      return { card, ready: can, reason: can ? null : `Can't answer ${answering.name}` };
    })
    .filter((x): x is { card: Card; ready: boolean; reason: string | null } => !!x)
    .sort((a, b) => Number(b.ready) - Number(a.ready));
  const current = cards.find((c) => c.ready && c.card.key === key) ?? null;
  const need = current && !answering ? needs(current.card) : null;
  const choose = (k: string) => {
    setKey(k);
    setHero(null);
    setRole(null);
    setError(null);
    Haptics.selectionAsync().catch(() => undefined);
  };
  const clear = () => {
    setKey(null);
    setHero(null);
    setRole(null);
    setError(null);
  };

  const go = async () => {
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      const r = answering
        ? await actions.respond({ playId: answering.playId, key: current.card.key })
        : await actions.play({ seriesId, key: current.card.key, position: need === 'hero' ? hero : null, role: need === 'role' ? role : null });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      clear();
      onDone(current.card, r.summary ?? '', r.state === 'pending');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const blocked = !current || (need === 'hero' && hero == null) || (need === 'role' && role == null);

  return (
    <Sheet ref={ref} title={answering ? `Answer ${answering.name}` : 'Your cards'} snapPoints={['85%']}
      onDismiss={() => {
        clear();
        onClosed();
      }}
      footer={<Button title={answering ? 'Answer' : 'Play'} disabled={blocked} busy={busy} onPress={() => void go()} />}>
      {cards.map(({ card, ready, reason }) => {
        const on = current?.card.key === card.key;
        return (
          <View key={card.id} style={[styles.row, on && styles.rowOn, !ready && styles.rowOff]}>
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !ready }} disabled={!ready}
              accessibilityLabel={ready ? `${card.name}. ${card.description}` : `${card.name}. ${reason ?? 'Not ready'}`}
              onPress={() => choose(card.key)} style={({ pressed }) => [styles.rowHead, pressed && styles.pressed]}>
              <PowerCardLite card={card} width={44} />
              <View style={styles.flex}>
                <Text variant="subheading" numberOfLines={1}>{card.name}</Text>
                <Text variant="small" muted numberOfLines={2}>{ready ? card.description : reason}</Text>
              </View>
              {on && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
            </Pressable>
            {on && need === 'hero' && (
              <View style={styles.choice}>
                <Text variant="small" muted>{`Pick one of ${opponentName}'s heroes`}</Text>
                <View style={styles.options}>
                  {Array.from({ length: state.opponentUnpicked }, (_, i) => i + 1).map((n) => (
                    <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: hero === n }} accessibilityLabel={`Hero ${n}, face down`}
                      onPress={() => setHero(n)} style={[styles.back, hero === n && styles.backOn]}>
                      <CardBack width={46} />
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            {on && need === 'role' && (
              <View style={styles.choice}>
                <Text variant="small" muted>Choose the role</Text>
                <View style={styles.options}>
                  {state.roles.map((r) => (
                    <Pressable key={r} accessibilityRole="radio" accessibilityState={{ checked: role === r }} onPress={() => setRole(r)}
                      style={[styles.role, role === r && styles.roleOn]}>
                      <Text variant="label" color={role === r ? colors.onAccent : colors.text}>{r}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            {on && error && <Text variant="small" color={colors.danger}>{error}</Text>}
          </View>
        );
      })}
    </Sheet>
  );
}

/**
 * Under your opponent's face: "Choosing a card" with the backs of the cards they hold (how many, never
 * which) while they have their cards open; otherwise fallback.
 */
export function OpponentChoosing({ leagueId, seriesId, fallback }: { leagueId: number; seriesId: number; fallback: string }) {
  const live = useSeriesCards(leagueId, seriesId, true);
  const count = live.data?.opponentChoosing ?? null;
  if (count == null) return <Text variant="small" muted>{fallback}</Text>;
  const shown = Math.min(count, 5);
  return (
    <View style={styles.choosing} accessible accessibilityLabel={`Choosing a card, ${count} in hand`}>
      <View style={[styles.fan, { width: 14 + (shown - 1) * 7 }]}>
        {Array.from({ length: shown }, (_, i) => (
          <View key={i} style={[styles.fanCard, { left: i * 7, transform: [{ rotate: `${(i - (shown - 1) / 2) * 9}deg` }] }]}>
            <CardBack width={14} />
          </View>
        ))}
      </View>
      <Text variant="small" style={styles.choosingText}>Choosing a card</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  choosing: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fan: { height: 22 },
  fanCard: { position: 'absolute', top: 0 },
  choosingText: { color: colors.text },
  root: { flex: 1, backgroundColor: '#05070D' },
  count: { position: 'absolute', top: 4, right: 4, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  countText: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 13, color: colors.onAccent },
  row: { borderRadius: radius.control, borderWidth: 1, borderColor: 'transparent', padding: space.sm, gap: space.md },
  rowOn: { borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  rowOff: { opacity: 0.45 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  choice: { gap: space.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  back: { padding: 3, borderRadius: 6, borderWidth: 2, borderColor: 'transparent' },
  backOn: { borderColor: colors.accent },
  role: { height: 40, paddingHorizontal: space.lg, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  roleOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  pressed: { opacity: 0.8 },
  beside: { width: 48, height: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
});
