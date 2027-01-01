import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { useIsFocused } from 'expo-router';
import { Check, Layers, Lock } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { type Card, type SeriesCards, useBrowsing, useCardActions, useCards, useSeriesCards } from '@/src/core/cards/api';
import { useToast } from '@/src/ui/Toast';
import { DeclareSheet } from '@/src/core/cards/CardChoiceSheet';
import { CardStage, StageButtons } from '@/src/core/cards/CardViewer';
import { limitOf, withoutLimit } from '@/src/core/cards/limits';
import { UseCardSheet } from '@/src/core/cards/UseCardSheet';
import { CardBack, copyOf, PowerCardLite } from '@/src/core/cards/PowerCard';
import { colors, fonts, iconSize, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

type Incoming = NonNullable<SeriesCards['incoming']>;


/** Cards played on you this session that you've seen land (answered or let go). */
const seen = new Set<number>();

/**
 * What the card did isn't on the card itself, so whoever it was played on is told once it has acted: which
 * hero or role was chosen, or the role a Veto drew (owner 2026-12-18: the page shouldn't just change).
 */
const tells = (card: Card): boolean =>
  card.play.choose === 'their_hero' || card.play.choose === 'role' || card.play.choose === 'option' || card.kind === 'role' || card.play.timing === 'answer';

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
export function MatchCards({ leagueId, seriesId, opponentName, button = true, beside, optionIcon, ownHeroes }: {
  leagueId: number;
  seriesId: number;
  opponentName: string;
  button?: boolean;
  beside?: boolean;
  /** The picture beside one of a card's own options, where it's declared: the game module draws it (MLBB: a battle spell's icon). */
  optionIcon?: (option: string) => ReactNode;
  /** Your hand this round, for a card that keeps one hero of it (the game module names them). */
  ownHeroes?: { id: number; name: string }[];
}) {
  const deck = useCards(leagueId);
  const live = useSeriesCards(leagueId, seriesId, true);
  // The match page sits over the tournament's page, and both hold this: only the one in front shows a card.
  const focused = useIsFocused();
  const sheet = useRef<BottomSheetModal>(null);
  const [open, setOpen] = useState<boolean>(false);
  const [answering, setAnswering] = useState<Incoming | null>(null);
  // A card that's used, not played on the game (Unbroken): its own sheet, once your cards have closed.
  const useSheet = useRef<BottomSheetModal>(null);
  const [using, setUsing] = useState<{ card: Card; at: number } | null>(null);
  useEffect(() => {
    if (!using) return;
    const t = setTimeout(() => useSheet.current?.present(), 250);
    return () => clearTimeout(t);
  }, [using]);
  // A card that declares a role or a battle spell: its own sheet, opened only once your cards have fully
  // closed (a sheet presented over one that's still closing brings that one back when it goes).
  const declareSheet = useRef<BottomSheetModal>(null);
  const toDeclare = useRef<Card | null>(null);
  const [declaring, setDeclaring] = useState<{ card: Card; at: number } | null>(null);
  useEffect(() => {
    if (!declaring) return;
    const t = setTimeout(() => declareSheet.current?.present(), 60);
    return () => clearTimeout(t);
  }, [declaring]);
  // broken: a defence stopped that card, so it comes apart on its stage (owner 2026-12-18: every defence).
  const [landing, setLanding] = useState<{ card: Card; title: string; line?: string; broken?: boolean } | null>(null);
  const [, setTick] = useState<number>(0);
  const actions = useCardActions(leagueId);
  const toast = useToast();
  const [letting, setLetting] = useState<boolean>(false);
  // Your card's state the last time it was looked at, so a change can land: let through, chosen, stopped.
  const before = useRef<{ playId: number; state: string; choiceCardId: number | null } | null>(null);
  // Your card waiting for their answer, put away to look at the page.
  const [putAway, setPutAway] = useState<number | null>(null);
  const state = live.data;
  // Yours as the copies you hold; one of theirs is drawn as the copy they played (every card exists once).
  const held = state?.mine;
  const byId = useMemo(() => {
    const own = new Map((held ?? []).map((c) => [c.cardId, c.rarity]));
    return new Map((deck.data ?? []).map((c) => [c.id, copyOf(c, own.get(c.id))]));
  }, [deck.data, held]);
  const theirCopy = (p: { cardId: number; rarity: string }): Card | null => {
    const card = byId.get(p.cardId);
    return card ? copyOf(card, p.rarity) : null;
  };
  // The deck is kept for an hour: a card that came out since (you hold it, or they played it) isn't in it
  // yet, so it's fetched again rather than left out.
  const refetchDeck = deck.refetch;
  const unknown = !!deck.data && !!state && [...state.mine.map((c) => c.cardId), state.incoming?.cardId, state.opponentPlay?.cardId, state.myPlay?.cardId]
    .some((id) => id != null && !byId.has(id));
  useEffect(() => {
    if (unknown) void refetchDeck();
  }, [unknown, refetchDeck]);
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
    const t = setTimeout(() => setLanding(null), landing.broken ? 3800 : 2600);
    return () => clearTimeout(t);
  }, [landing]);
  const mine = state?.myPlay ?? null;
  useEffect(() => {
    if (!mine) return;
    const was = before.current;
    before.current = { playId: mine.playId, state: mine.state, choiceCardId: mine.choiceCardId ?? null };
    if (!was || was.playId !== mine.playId || was.state === mine.state) return;
    const card = byId.get(mine.cardId);
    if (!card) return;
    // You chose for the card your answer bounced back (a Mirror on a spell card): theirs breaks, with what it
    // did to them under it, as an answer that needs no choice lands.
    const bounced = was.state === 'choosing' && was.choiceCardId !== null && was.choiceCardId !== mine.cardId ? byId.get(was.choiceCardId) : undefined;
    if (mine.state === 'applied' && bounced) setLanding({ card: bounced, title: 'You stopped it', line: mine.summary, broken: true });
    // Through and done: what it did (you chose for it, or they let it go).
    else if (mine.state === 'applied') setLanding({ card, title: was.state === 'choosing' ? 'You played' : `${opponentName} let it go`, line: mine.summary });
    // Stopped: answered while it waited, or after it had acted (Deny, Switcheroo). Yours breaks, then their
    // card lands and says so. Not one that came to nothing once you chose.
    else if (mine.state === 'cancelled' && was.state !== 'choosing') setLanding({ card, title: `${opponentName} stopped it`, broken: true });
  }, [mine, byId, opponentName]);
  if (!state || !deck.data) return null;
  const ready = state.mine.filter((c) => c.ready).length;
  // A card waiting on you stays until you answer it or let it go.
  const incoming = focused && state.incoming ? state.incoming : null;
  const waiting = focused && mine?.state === 'pending' && putAway !== mine.playId ? mine : null;
  const waitingCard = waiting ? (byId.get(waiting.cardId) ?? null) : null;
  const incomingCard = incoming ? theirCopy(incoming) : null;
  // A card of theirs that isn't waiting for your answer: one nobody can answer (played on themselves), an
  // answer of theirs, or one a Ward stopped.
  const theirs = focused && !incoming && state.opponentPlay && !seen.has(state.opponentPlay.playId) ? state.opponentPlay : null;
  const theirCard = theirs ? theirCopy(theirs) : null;
  const sawIt = (playId: number) => {
    seen.add(playId);
    setTick((t) => t + 1);
  };

  const letGo = async (i: Incoming) => {
    setLetting(true);
    try {
      const r = await actions.letGo({ playId: i.playId });
      // Through and done, and the card says it all: you know. Otherwise what it did lands once it has
      // acted: now, or after they've chosen (owner 2026-12-18: your hand shouldn't just shrink without a word).
      const card = byId.get(i.cardId);
      if (r.state !== 'choosing' && !(card && tells(card))) seen.add(i.playId);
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

      {/* A card waiting for your answer lands, full screen: one played on you, or one they played on themselves. */}
      <Modal visible={!!incoming && !!incomingCard && !shown} transparent animationType="fade" statusBarTranslucent onRequestClose={() => undefined}>
        <GestureHandlerRootView style={styles.root}>
          {incoming && incomingCard && (
            // Nothing to close it with (owner 2026-12-18): it waits for you. Under it, only what they declared
            // with it (owner 2026-12-30: you see the spell or the role before you answer).
            <CardStage key={incoming.playId} card={incomingCard} title={`${opponentName} played`} line={incoming.declared ?? undefined}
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
            <CardStage key={theirs.playId} card={theirCard} onClose={() => sawIt(theirs.playId)} title={`${opponentName} played`} broken={theirs.state === 'blocked'}
              line={theirs.state === 'blocked' || tells(theirCard) ? theirs.summary : undefined}
              footer={<StageButtons actions={[{ label: 'OK', onPress: () => sawIt(theirs.playId) }]} />} />
          )}
        </GestureHandlerRootView>
      </Modal>

      <CardsSheet ref={sheet} open={shown} leagueId={leagueId} seriesId={seriesId} state={state} byId={byId}
        answering={answering}
        onUse={(card) => {
          setOpen(false);
          setUsing({ card, at: Date.now() });
        }}
        onDeclare={(card) => {
          toDeclare.current = card;
          setOpen(false);
        }}
        onClosed={() => {
          up.current = false;
          setOpen(false);
          setAnswering(null);
          if (toDeclare.current) {
            setDeclaring({ card: toDeclare.current, at: Date.now() });
            toDeclare.current = null;
          }
        }}
        onDone={(card, line, state) => {
          const stopped = answering ? theirCopy(answering) : null;
          if (answering) seen.add(answering.playId);
          setOpen(false);
          setAnswering(null);
          // Your answer stopped their card: theirs breaks, with what yours did under it. One that lets
          // theirs stand (Leech) lands as your own card, below.
          // Not yet when theirs now asks you for a choice (a spell card you mirrored): its sheet opens, and it
          // lands once you've chosen.
          if (stopped && card.play.stops && state !== 'choosing') setLanding({ card: stopped, title: 'You stopped it', line, broken: true });
          // A card on them waits for their answer, or for your choice: what it did shows once it has.
          // Stopped by a guard they had up (a Ward): yours breaks.
          else if (state !== 'pending' && state !== 'choosing') setLanding({ card, title: 'You played', line, broken: state === 'blocked' });
        }} />

      <UseCardSheet ref={useSheet} card={using?.card ?? null} />
      <DeclareSheet ref={declareSheet} leagueId={leagueId} seriesId={seriesId} card={declaring?.card ?? null} roles={state.roles} ownHeroes={ownHeroes} optionIcon={optionIcon}
        onPlayed={(card, line, played) => {
          // It waits for their answer; done already (they have no login, or a Ward stopped it), it lands now.
          if (played !== 'pending' && played !== 'choosing') setLanding({ card, title: 'You played', line, broken: played === 'blocked' });
        }} />

      {/* What your card did. */}
      <Modal visible={!!landing && focused} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setLanding(null)}>
        <GestureHandlerRootView style={styles.root}>
          {landing && (
            <CardStage card={landing.card} onClose={() => setLanding(null)} title={landing.title} line={landing.line} broken={landing.broken} />
          )}
        </GestureHandlerRootView>
      </Modal>
    </>
  );
}

/**
 * Your cards in a bottom sheet (owner 2026-12-18: the dial you swiped was hard to use): one row a card,
 * the ones you can play first, the rest dimmed with why. Tap one and the button at the bottom plays it;
 * nothing else is chosen here (a card that declares a role or a spell asks in its own sheet before it's
 * played; one that points at a hero asks once it's through).
 * When answering a card played on you, only the cards that can answer it are lit.
 */
function CardsSheet({ ref, open, leagueId, seriesId, state, byId, answering, onUse, onDeclare, onClosed, onDone }: {
  ref: RefObject<BottomSheetModal | null>;
  open: boolean;
  leagueId: number;
  seriesId: number;
  state: SeriesCards;
  byId: Map<number, Card>;
  answering: Incoming | null;
  /** A card that's used, not played on the game: the caller opens its own sheet. */
  onUse: (card: Card) => void;
  /** A card that declares a role or a battle spell as it's played: the caller opens the sheet that asks. */
  onDeclare: (card: Card) => void;
  onClosed: () => void;
  /** state: applied or blocked, it's done; pending or choosing, it waits (for their answer, or for your choice). */
  onDone: (card: Card, line: string, state: string) => void;
}) {
  const actions = useCardActions(leagueId);
  useBrowsing(leagueId, seriesId, open);
  const [key, setKey] = useState<string | null>(null);
  // The locked card whose reason is showing.
  const [asked, setAsked] = useState<string | null>(null);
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
  const clear = () => {
    setKey(null);
    setAsked(null);
    setError(null);
  };

  const go = async () => {
    if (!current) return;
    if (current.card.play.timing === 'outside') {
      const card = current.card;
      clear();
      return onUse(card);
    }
    if (!answering && (current.card.play.choose === 'role' || current.card.play.choose === 'option' || current.card.play.choose === 'own_hero')) {
      const card = current.card;
      clear();
      return onDeclare(card);
    }
    setBusy(true);
    setError(null);
    try {
      const r = answering
        ? await actions.respond({ playId: answering.playId, key: current.card.key })
        : await actions.play({ seriesId, key: current.card.key });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      clear();
      onDone(current.card, r.summary ?? '', r.state);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet ref={ref} title={answering ? `Answer ${answering.name}` : 'Your cards'} snapPoints={['85%']}
      onDismiss={() => {
        clear();
        onClosed();
      }}
      footer={<Button title={answering ? 'Answer' : 'Play'} disabled={!current} busy={busy} onPress={() => void go()} />}>
      {cards.map(({ card, ready, reason }) => {
        const on = current?.card.key === card.key;
        const limit = limitOf(card.cooldown);
        // Locked: something it needs isn't there yet. Tap it and it says what (owner 2026-12-19: a lock, not
        // a line of text under every card). An answer that just waits for a card to answer has no lock.
        const locked = !ready && !!reason;
        const told = locked && asked === card.key;
        return (
          <View key={card.id} style={[styles.row, on && styles.rowOn]}>
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !ready }} disabled={!ready && !locked}
              accessibilityLabel={ready ? `${card.name}. ${card.description}` : locked ? `${card.name}. Locked. ${reason}` : `${card.name}. ${card.description}. Not now`}
              onPress={() => {
                if (ready) setKey(card.key);
                else setAsked(told ? null : card.key);
                setError(null);
                Haptics.selectionAsync().catch(() => undefined);
              }}
              style={({ pressed }) => [styles.rowHead, pressed && styles.pressed]}>
              {/* Ticked or locked on its own picture, so the words keep the row's whole width. */}
              {/* A card you can't play now is dimmed, its lock isn't. */}
              <View>
                <View style={!ready && styles.rowOff}>
                  <PowerCardLite card={card} width={44} />
                </View>
                {on && (
                  <View style={styles.tick}>
                    <Check size={11} strokeWidth={3} color={colors.onAccent} />
                  </View>
                )}
                {locked && (
                  <View style={[styles.tick, styles.lock]}>
                    <Lock size={12} strokeWidth={2.5} color={colors.text} />
                  </View>
                )}
              </View>
              <View style={[styles.flex, !ready && styles.rowOff]}>
                <View style={styles.nameLine}>
                  <Text variant="subheading" numberOfLines={1} style={styles.name}>{card.name}</Text>
                  {/* How often it can be played, as an icon: the words are on the card itself. */}
                  {limit && (
                    <View accessible accessibilityLabel={limit.label}>
                      <limit.icon size={14} strokeWidth={2.25} color={colors.textMuted} />
                    </View>
                  )}
                </View>
                <Text variant="small" muted>{withoutLimit(card.description)}</Text>
              </View>
            </Pressable>
            {told && <Text variant="small" style={styles.reason}>{reason}</Text>}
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
  return <Choosing backs={Math.min(count, 5)} label={`Choosing a card, ${count} in hand`} />;
}

/** "Choosing a card" over the backs of cards: as many as they hold for their opponent, one for someone watching (never how many). */
export function Choosing({ backs: shown, label }: { backs: number; label: string }) {
  return (
    <View style={styles.choosing} accessible accessibilityLabel={label}>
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
  row: { borderRadius: radius.control, borderWidth: 1, borderColor: 'transparent', padding: space.sm, gap: space.sm },
  rowOn: { borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  rowOff: { opacity: 0.45 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1 },
  reason: { color: colors.text, marginLeft: 44 + space.md },
  lock: { backgroundColor: colors.surfaceRaised, borderColor: colors.surface, width: 24, height: 24, borderRadius: 12 },
  tick: {
    position: 'absolute', right: -6, bottom: -6, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.surfaceRaised,
  },
  flex: { flex: 1 },
  pressed: { opacity: 0.8 },
  beside: { width: 48, height: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
});
