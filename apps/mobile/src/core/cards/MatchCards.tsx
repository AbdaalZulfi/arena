import * as Haptics from 'expo-haptics';
import { Layers, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type Card, type SeriesCards, useBrowsing, useCardActions, useCards, useSeriesCards } from '@/src/core/cards/api';
import { CardDial } from '@/src/core/cards/CardDial';
import { CardStage, StageButtons } from '@/src/core/cards/CardViewer';
import { CARD_RATIO, CardBack } from '@/src/core/cards/PowerCard';
import { colors, fonts, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

type Incoming = NonNullable<SeriesCards['incoming']>;

/** Cards played on you this session that you've seen land (answered or let go). */
const seen = new Set<number>();

/**
 * Power cards in a tournament match (PLAN.md 3.9; user decisions 2026-12-17): the cards button on your
 * Your turn card (top right, with how many you can play), your collection to swipe through and play
 * from, and a card played on you landing full screen with Respond or Let it go. Only yours: nobody sees
 * another player's cards until they're played.
 */
export function MatchCards({ leagueId, seriesId, opponentName }: { leagueId: number; seriesId: number; opponentName: string }) {
  const deck = useCards(leagueId);
  const live = useSeriesCards(leagueId, seriesId, true);
  const [open, setOpen] = useState<boolean>(false);
  const [answering, setAnswering] = useState<Incoming | null>(null);
  const [landing, setLanding] = useState<{ card: Card; title: string; line: string } | null>(null);
  const [, setTick] = useState<number>(0);
  const state = live.data;
  const byId = useMemo(() => new Map((deck.data ?? []).map((c) => [c.id, c])), [deck.data]);
  if (!state || !deck.data) return null;
  const ready = state.mine.filter((c) => c.ready).length;
  const incoming = state.incoming && !seen.has(state.incoming.playId) ? state.incoming : null;
  const incomingCard = incoming ? (byId.get(incoming.cardId) ?? null) : null;

  const letGo = (i: Incoming) => {
    seen.add(i.playId);
    setTick((t) => t + 1);
  };

  return (
    <>
      {state.mine.length > 0 && (
        <View>
          <IconButton icon={Layers} label={`Your power cards, ${ready} ready`} onPress={() => setOpen(true)} />
          {ready > 0 && (
            <View pointerEvents="none" style={styles.count}>
              <Text fixed style={styles.countText}>{ready}</Text>
            </View>
          )}
        </View>
      )}

      {/* A card played on you lands, full screen. */}
      <Modal visible={!!incoming && !!incomingCard && !answering && !open} transparent animationType="fade" statusBarTranslucent
        onRequestClose={() => {
          if (incoming) letGo(incoming);
        }}>
        <GestureHandlerRootView style={styles.root}>
          {incoming && incomingCard && (
            <CardStage key={incoming.playId} card={incomingCard} onClose={() => letGo(incoming)} title={`${opponentName} played`} line={incoming.summary}
              footer={
                <StageButtons actions={incoming.answerable.length > 0
                  ? [{ label: 'Respond', onPress: () => setAnswering(incoming) }, { label: 'Let it go', quiet: true, onPress: () => letGo(incoming) }]
                  : [{ label: 'OK', onPress: () => letGo(incoming) }]} />
              } />
          )}
        </GestureHandlerRootView>
      </Modal>

      <Collection visible={open || !!answering} leagueId={leagueId} seriesId={seriesId} state={state} byId={byId} opponentName={opponentName}
        answering={answering}
        onClose={() => {
          setOpen(false);
          setAnswering(null);
        }}
        onDone={(card, line) => {
          if (answering) seen.add(answering.playId);
          setOpen(false);
          setAnswering(null);
          setLanding({ card, title: 'You played', line });
        }} />

      {/* What your card did. */}
      <Modal visible={!!landing} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setLanding(null)}>
        <GestureHandlerRootView style={styles.root}>
          {landing && (
            <CardStage card={landing.card} onClose={() => setLanding(null)} title={landing.title} line={landing.line}
              footer={<StageButtons actions={[{ label: 'OK', onPress: () => setLanding(null) }]} />} />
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
 * Your cards on a dial (owner, 2026-12-18), centered on the screen: swipe to turn it, the front card is the
 * one you play; the ones you can play lit, the rest dark with why. When answering a card played on you,
 * only the cards that can answer it are lit.
 */
function Collection({ visible, leagueId, seriesId, state, byId, opponentName, answering, onClose, onDone }: {
  visible: boolean;
  leagueId: number;
  seriesId: number;
  state: SeriesCards;
  byId: Map<number, Card>;
  opponentName: string;
  answering: Incoming | null;
  onClose: () => void;
  onDone: (card: Card, line: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const actions = useCardActions(leagueId);
  useBrowsing(leagueId, seriesId, visible);
  const [index, setIndex] = useState<number>(0);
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
  // The front card as big as fits between the header, what you choose below it and the button.
  const room = height - insets.top - insets.bottom - HEAD - BUTTON - BELOW * 2 - space.md * 4;
  const cardW = Math.floor(Math.min(width * 0.58, room / (CARD_RATIO * 1.08), 300));
  const pickCard = (i: number) => {
    setIndex(i);
    setHero(null);
    setRole(null);
    setError(null);
  };
  const current = cards[Math.min(index, cards.length - 1)];
  const need = current && !answering && current.ready ? needs(current.card) : null;

  const go = async () => {
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      const r = answering
        ? await actions.respond({ playId: answering.playId, key: current.card.key })
        : await actions.play({ seriesId, key: current.card.key, position: need === 'hero' ? hero : null, role: need === 'role' ? role : null });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setHero(null);
      setRole(null);
      onDone(current.card, r.summary ?? '');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const label = !current ? '' : answering ? `Answer with ${current.card.name}` : `Play ${current.card.name}`;
  const blocked = !current?.ready || (need === 'hero' && hero == null) || (need === 'role' && role == null);

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.root}>
        <View style={[styles.sheet, { paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.lg }]}>
          <View style={styles.head}>
            <Text fixed style={styles.title} numberOfLines={1}>{answering ? `Answer ${answering.name}` : 'Your cards'}</Text>
            <IconButton icon={X} label="Close" onPress={onClose} color="#E5E7EB" />
          </View>
          {/* The card dead center between the header and the button; what you choose hangs just under it. */}
          <View style={styles.middle}>
            <View>
            <CardDial cards={cards} index={Math.min(index, Math.max(0, cards.length - 1))} onIndex={pickCard} cardW={cardW} />

          <View style={styles.below}>
            {cards.length > 1 && (
              <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {cards.map((c, i) => <View key={c.card.id} style={[styles.dot, i === index && styles.dotOn]} />)}
              </View>
            )}
            {current && !current.ready && <Text fixed style={styles.reason}>{current.reason}</Text>}
            {need === 'hero' && (
              <View style={styles.choice}>
                <Text fixed style={styles.ask}>{`Pick one of ${opponentName}'s heroes`}</Text>
                <View style={styles.backs}>
                  {Array.from({ length: state.opponentUnpicked }, (_, i) => i + 1).map((n) => (
                    <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: hero === n }} accessibilityLabel={`Hero ${n}, face down`}
                      onPress={() => setHero(n)} style={[styles.back, hero === n && styles.backOn]}>
                      <CardBack width={46} />
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            {need === 'role' && (
              <View style={styles.choice}>
                <Text fixed style={styles.ask}>Choose the role</Text>
                <View style={styles.roles}>
                  {state.roles.map((r) => (
                    <Pressable key={r} accessibilityRole="radio" accessibilityState={{ checked: role === r }} onPress={() => setRole(r)}
                      style={[styles.role, role === r && styles.roleOn]}>
                      <Text fixed style={[styles.roleText, role === r && styles.roleTextOn]}>{r}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            {error && <Text fixed style={styles.error}>{error}</Text>}
          </View>
            </View>
          </View>

          {current && (
            <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: blocked, busy }} disabled={blocked || busy}
              onPress={() => void go()} style={({ pressed }) => [styles.primary, blocked && styles.primaryOff, (pressed || busy) && styles.pressed]}>
              <Text fixed style={[styles.primaryText, blocked && styles.primaryTextOff]}>{label}</Text>
            </Pressable>
          )}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** Heights the dial leaves room for: the header row, what you choose under the card, the button. */
const HEAD = 48;
const BELOW = 130;
const BUTTON = 52;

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
  sheet: { flex: 1, gap: space.md },
  head: { minHeight: HEAD, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space.lg, paddingRight: space.md },
  title: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, letterSpacing: 0.6, color: '#F9FAFB', flexShrink: 1 },
  middle: { flex: 1, justifyContent: 'center' },
  below: { position: 'absolute', top: '100%', left: 0, right: 0, marginTop: space.md, alignItems: 'center', gap: space.md, paddingHorizontal: space.lg },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#374151' },
  dotOn: { backgroundColor: '#E5E7EB' },
  reason: { fontSize: 15, color: '#9CA3AF', textAlign: 'center' },
  choice: { alignItems: 'center', gap: space.sm },
  ask: { fontSize: 14, color: '#D1D5DB' },
  backs: { flexDirection: 'row', gap: space.sm },
  back: { padding: 3, borderRadius: 6, borderWidth: 2, borderColor: 'transparent' },
  backOn: { borderColor: colors.accent },
  roles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  role: { height: 40, paddingHorizontal: space.lg, borderRadius: 8, borderWidth: 1, borderColor: '#374151', alignItems: 'center', justifyContent: 'center' },
  roleOn: { backgroundColor: '#F9FAFB', borderColor: '#F9FAFB' },
  roleText: { fontFamily: fonts.bold, fontSize: 14, color: '#E5E7EB' },
  roleTextOn: { color: '#111827' },
  error: { fontSize: 14, color: colors.danger, textAlign: 'center' },
  primary: { marginHorizontal: space.lg, height: 52, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  primaryOff: { backgroundColor: '#1F2937' },
  primaryText: { fontFamily: fonts.bold, fontSize: 17, color: colors.onAccent },
  primaryTextOff: { color: '#6B7280' },
  pressed: { opacity: 0.8 },
});
