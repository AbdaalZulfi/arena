import * as Haptics from 'expo-haptics';
import { Sparkles, X } from 'lucide-react-native';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, makeMutable, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, type SharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Line, LinearGradient, Path, Rect, Stop, SvgXml } from 'react-native-svg';

import { useOpenPack, type Card, type Pack } from '@/src/core/cards/api';
import { CARD_CORNER, CARD_RATIO, CARD_WIDTH, CardBack, copyOf, KIND_COLOURS, PowerCard } from '@/src/core/cards/PowerCard';
import { StageButtons } from '@/src/core/cards/CardViewer';
import { outline } from '@/src/core/cards/outline';
import { fonts, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

/** How far round the finger the foil comes off (owner 2027-01-01: "my finger should have a bigger radius"; it was 26). */
const TIP = 46;
/** Scratched this much of it, the card turns over: two or three strokes (owner: "you don't need to do the whole thing"). */
const ENOUGH = 0.36;
/** The scratch is laid down in pieces this long, and there are so many of them; with all used it has been scratched enough. */
const PIECE = 14;
const PIECES = 110;
/** The coverage grid the scratching is counted on. */
const COLS = 8;
const ROWS = 12;
/** The card's stage is the night of the card viewer in either theme: light only shows in the dark. */
const NIGHT = '#03050A', PALE = '#F9FAFB', SOFT = '#9CA3AF', GOLD = '#F59E0B';
/** What lies under the foil: the kind's colour, deep in shadow. */
const UNDER: Record<string, string> = { luck: '#1F0F45', rival: '#3A0D12', role: '#04261F', guard: '#0F1D47' };
/** The light behind the card is drawn this small and enlarged by the graphics chip: it is soft, so nobody sees it, and a picture the size of the screen costs a phone dear. */
const GLOW = 200;

/** One piece of the scratch: where it starts, how long it is and which way it goes. Length below 0: not used yet. */
interface Piece { x: number; y: number; long: number; way: number }
const UNUSED: Piece = { x: 0, y: 0, long: -1, way: 0 };

/**
 * A pack scratched open (owner 2026-12-18): foil over the card; scratch it off with a finger. What's inside was
 * decided when the pack was made; the first scratch opens it, the rest only shows it. Kept plain (owner
 * 2027-01-01, of a version that shook, sparked and burst: "so much shit is happening and then it just feels
 * laggy ... just have a simple scratch and it has a big reveal, nothing else"): the foil comes off under the
 * finger, and with a third of it gone the card turns over, once, with a light coming up behind it, in the
 * kind's colour for a rare and in gold for a legendary (even odds). It can also be a dud (packs from before
 * 2026-12-18). Under the foil is a plain dark ground, never the card, so its rarity is a surprise.
 * `trial`: an admin trying it out (PackTrial); nothing is asked of the server.
 *
 * Smooth on a phone: while the finger moves, plain views are only moved, by the UI thread. Nothing is drawn
 * again. (The foil used to be cut with an SVG mask, which Android draws anew, in software, on every move.)
 */
export function ScratchPack({ leagueId, pack, card, onClose, trial, onAgain }: {
  leagueId: number;
  pack: Pack;
  card: Card | undefined;
  onClose: () => void;
  trial?: 'rare' | 'legendary';
  onAgain?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const open = useOpenPack(leagueId);
  const cardW = Math.min(width - space.edge * 2, 300);
  const cardH = Math.round(cardW * CARD_RATIO);
  const opened = pack.openedAt != null;

  const [revealed, setRevealed] = useState<boolean>(opened);
  const [won, setWon] = useState<boolean | null>(pack.won ?? null);
  const [rarity, setRarity] = useState<string | null>(pack.rarity ?? null);
  const [waiting, setWaiting] = useState<boolean>(false);
  const tint = KIND_COLOURS[pack.card.kind] ?? KIND_COLOURS.luck!;
  const legendary = rarity === 'legendary', name = pack.card.name;

  // The scratch lives on the UI thread. Each piece has its own value, so a move wakes only the piece it changes.
  const pieces = useMemo(() => Array.from({ length: PIECES }, () => makeMutable<Piece>(UNUSED)), []);
  const used = useSharedValue<number>(-1);
  const cells = useSharedValue<boolean[]>([]);
  const count = useSharedValue<number>(0);
  const over = useSharedValue<boolean>(opened);

  // 0: the foil faces us. 1: the card does.
  const turn = useSharedValue<number>(opened ? 1 : 0);
  const lift = useSharedValue<number>(0);
  const glow = useSharedValue<number>(0);
  const spin = useSharedValue<number>(0);
  const light = useSharedValue<number>(0.3);
  const twinkle = useSharedValue<number>(0.5);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // Opened on the first scratch (not when the screen shows: closing it unscratched leaves it sealed).
  // The answer was fixed when the pack was made; it's asked for once.
  const started = useRef<boolean>(opened);
  const start = () => {
    if (started.current) return;
    started.current = true;
    if (trial) {
      setRarity(trial);
      setWon(true);
      return;
    }
    open.mutate(pack.id, { onSuccess: (p) => { setRarity(p.rarity ?? null); setWon(p.won ?? false); }, onError: () => (started.current = false) });
  };

  // Scratched enough and the answer is here: over it goes.
  useEffect(() => {
    if (waiting && won !== null) {
      setWaiting(false);
      show();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, won]);
  // No answer: another scratch asks again.
  useEffect(() => {
    if (!open.isError) return;
    setWaiting(false);
    count.value = Math.floor(COLS * ROWS * ENOUGH * 0.8);
    used.value = Math.min(used.value, PIECES - 30);
    over.value = false;
  }, [open.isError, count, used, over]);

  const reveal = () => {
    if (revealed || waiting) return;
    start();
    over.value = true;
    setWaiting(true);
  };

  const show = () => {
    const long = legendary ? 900 : 650, out = Easing.out(Easing.cubic);
    if (still) turn.value = withTiming(1, { duration: 1 });
    else {
      turn.value = withTiming(1, { duration: long, easing: Easing.inOut(Easing.cubic) });
      lift.value = withSequence(withTiming(1, { duration: long * 0.5, easing: out }), withTiming(0, { duration: long * 0.75, easing: Easing.inOut(Easing.cubic) }));
      // One shine across the card as it comes to rest.
      light.value = withSequence(withTiming(-1.8, { duration: 0 }), withDelay(long * 0.75, withTiming(1.8, { duration: 1000, easing: Easing.inOut(Easing.quad) })), withTiming(0.3, { duration: 0 }));
    }
    if (won) {
      glow.value = still ? 0.7 : withDelay(long * 0.45, withSequence(withTiming(1, { duration: 320, easing: out }), withTiming(legendary ? 0.8 : 0.55, { duration: 1200, easing: Easing.inOut(Easing.quad) })));
      if (legendary && !still) {
        spin.value = withRepeat(withTiming(1, { duration: 60000, easing: Easing.linear }), -1, false);
        twinkle.value = withDelay(long, withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), -1, true));
      }
    }
    // The words and buttons come once it lies still, so that nothing is laid out while it turns.
    timer.current = setTimeout(() => {
      setRevealed(true);
      if (Platform.OS !== 'web') void Haptics.notificationAsync(won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    }, still ? 0 : long);
  };

  const tick = () => {
    if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined);
  };
  const scratchAt = (x: number, y: number, first: boolean) => {
    'worklet';
    if (over.value) return;
    if (first) {
      used.value = Math.min(PIECES - 1, used.value + 1);
      pieces[used.value]!.value = { x, y, long: 0, way: 0 };
    }
    const at = pieces[used.value]!, { x: fx, y: fy } = at.value, dx = x - fx, dy = y - fy, far = Math.hypot(dx, dy);
    if (!first && far < 1) return;
    // The newest piece stretches after the finger; once it is long enough the next one goes on from its end.
    if (!first) at.value = { x: fx, y: fy, long: far, way: Math.atan2(dy, dx) };
    if (far >= PIECE && used.value < PIECES - 1) {
      used.value += 1;
      pieces[used.value]!.value = { x, y, long: 0, way: 0 };
    }
    // Count the cells the finger passed over, all along its way: a fast stroke has few points.
    const seen = cells.value, before = count.value, long = far * far;
    let n = before;
    for (let r = 0; r < ROWS; r++) {
      for (let k = 0; k < COLS; k++) {
        const id = r * COLS + k;
        if (seen[id]) continue;
        const cx = ((k + 0.5) * cardW) / COLS - fx, cy = ((r + 0.5) * cardH) / ROWS - fy;
        const t = long > 0 ? Math.min(1, Math.max(0, (cx * dx + cy * dy) / long)) : 0;
        if (Math.hypot(cx - dx * t, cy - dy * t) <= TIP) {
          seen[id] = true;
          n++;
        }
      }
    }
    if (n !== before) {
      count.value = n;
      if (Math.floor(n / 6) !== Math.floor(before / 6)) runOnJS(tick)();
    }
    if (n >= COLS * ROWS * ENOUGH || (used.value === PIECES - 1 && far >= PIECE)) {
      over.value = true;
      runOnJS(reveal)();
    }
  };
  const scratch = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => {
      runOnJS(start)();
      scratchAt(e.x, e.y, true);
    })
    .onUpdate((e) => scratchAt(e.x, e.y, false));

  const turning = useAnimatedStyle(() => ({ transform: [{ perspective: 1100 }, { scale: 1 + 0.14 * lift.value }, { rotateY: `${turn.value * 180}deg` }] }));
  const foilSide = useAnimatedStyle(() => ({ opacity: turn.value < 0.5 ? 1 : 0 }));

  const ground = useMemo(() => <Foil width={cardW} height={cardH} title={pack.title} />, [cardW, cardH, pack.title]);
  const laid = useMemo(() => pieces.map((at, i) => <ScratchPiece key={i} at={at} colour={UNDER[pack.card.kind] ?? UNDER.luck!} />), [pieces, pack.card.kind]);
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} transparent={false}>
      <GestureHandlerRootView style={[styles.root, { paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.lg }]}>
        {/* Both lights and both copies are there from the start, so nothing has to be made when the answer comes. */}
        {(['rare', 'legendary'] as const).map((r) => (
          <Behind key={r} gold={r === 'legendary'} colour={r === 'legendary' ? GOLD : tint.mid} shown={rarity === null || rarity === r} width={width} height={height} glow={glow} spin={spin} />
        ))}
        <View style={styles.top}>
          <View style={styles.flex}>
            <Text variant="small" color={SOFT} numberOfLines={1}>{pack.title}</Text>
            <Text fixed style={styles.title} numberOfLines={1}>{revealed ? (won ? (legendary ? `Legendary ${name}` : `${name} is yours`) : 'A dud') : `${name} is inside`}</Text>
          </View>
          <IconButton icon={X} label="Close" onPress={onClose} color={PALE} />
        </View>

        <View style={styles.stage}>
          <Animated.View style={[{ width: cardW, height: cardH }, turning]}>
            {/* Drawn from the start, behind the foil: drawn first as it turned, it held the turn up for 0.4 s. */}
            <View style={[StyleSheet.absoluteFill, styles.turned]} pointerEvents="none">
              {card && won !== false && (['legendary', 'rare'] as const).filter((r) => !opened || r === (rarity ?? 'rare')).map((r) => (
                <Inside key={r} card={card} rarity={r} width={cardW} light={light} twinkle={twinkle} shown={rarity === null || rarity === r} told={revealed} />
              ))}
              {(won === false || !card) && <View style={styles.dud}><CardBack width={cardW} /></View>}
              {won === false && (
                <View style={[StyleSheet.absoluteFill, styles.dudWord]}>
                  <Text fixed style={styles.dudText}>Dud</Text>
                </View>
              )}
            </View>
            {!opened && (
              <GestureDetector gesture={scratch}>
                <Animated.View style={[StyleSheet.absoluteFill, styles.cut, { borderRadius: (CARD_CORNER * cardW) / CARD_WIDTH }, foilSide]} pointerEvents={revealed ? 'none' : 'auto'}
                  accessible accessibilityLabel={`A sealed pack for ${name}. Scratch it`} accessibilityElementsHidden={revealed} importantForAccessibility={revealed ? 'no-hide-descendants' : 'yes'}>
                  {ground}
                  <View pointerEvents="none" style={StyleSheet.absoluteFill}>{laid}</View>
                </Animated.View>
              </GestureDetector>
            )}
          </Animated.View>
        </View>

        <View style={styles.foot}>
          {revealed ? (
            <>
              <Text color="#E5E7EB" style={styles.center}>{trial ? 'Only a test: nobody gets a card.' : !won ? 'Win another title for another go.' : legendary ? 'The legendary one. Play it in your next tournament.' : 'The rare one. Defend the title for another go at the legendary.'}</Text>
              <StageButtons actions={[{ label: 'Done', onPress: onClose }, ...(onAgain ? [{ label: 'Another', onPress: onAgain, quiet: true }] : [])]} />
            </>
          ) : open.isError ? (
            <Text style={styles.center} color="#FCA5A5">{(open.error as Error).message}</Text>
          ) : (
            <View style={styles.hint}>
              <Text color={SOFT}>Rare or legendary? Scratch it with your finger</Text>
              <IconButton icon={Sparkles} label="Scratch it all" onPress={reveal} disabled={waiting} color={PALE} />
            </View>
          )}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** One piece of the scratch: a round end where it starts and a bar to where it has got to. The next piece's round end closes it. */
const ScratchPiece = memo(function ScratchPiece({ at, colour }: { at: SharedValue<Piece>; colour: string }) {
  const end = useAnimatedStyle(() => ({ opacity: at.value.long < 0 ? 0 : 1, transform: [{ translateX: at.value.x - TIP }, { translateY: at.value.y - TIP }] }));
  const tip = useAnimatedStyle(() => {
    const { x, y, long, way } = at.value;
    return { opacity: long > 0 ? 1 : 0, transform: [{ translateX: x + Math.cos(way) * long - TIP }, { translateY: y + Math.sin(way) * long - TIP }] };
  });
  const bar = useAnimatedStyle(() => {
    const { x, y, long, way } = at.value;
    // Turned and stretched about its own middle, which lies halfway along the piece.
    return { opacity: long > 0 ? 1 : 0, transform: [{ translateX: x + (Math.cos(way) * long) / 2 - TIP }, { translateY: y + (Math.sin(way) * long) / 2 - TIP }, { rotate: `${way}rad` }, { scaleX: Math.max(long, 0.01) / (TIP * 2) }] };
  });
  return (
    <>
      <Animated.View style={[styles.piece, styles.round, { backgroundColor: colour }, end]} />
      <Animated.View style={[styles.piece, { backgroundColor: colour }, bar]} />
      <Animated.View style={[styles.piece, styles.round, { backgroundColor: colour }, tip]} />
    </>
  );
});

/** One of the two copies that may be inside; until it is known which, both are drawn, one behind the other. Nothing says which it is, a screen reader included, until it is out. */
const Inside = memo(function Inside({ card, rarity, width, light, twinkle, shown, told }: { card: Card; rarity: string; width: number; light: SharedValue<number>; twinkle: SharedValue<number>; shown: boolean; told: boolean }) {
  const quiet = !shown || !told;
  const face = useMemo(() => <PowerCard card={copyOf(card, rarity)} width={width} light={light} twinkle={twinkle} />, [card, rarity, width, light, twinkle]);
  return (
    <View style={[StyleSheet.absoluteFill, !shown && styles.away]} aria-hidden={quiet} accessibilityElementsHidden={quiet} importantForAccessibility={quiet ? 'no-hide-descendants' : 'auto'}>
      {face}
    </View>
  );
});

/** The light that comes up behind the card as it lands: a glow in the kind's colour, or gold over the whole screen with slow rays in it. */
const Behind = memo(function Behind({ gold, colour, shown, width, height, glow, spin }: { gold: boolean; colour: string; shown: boolean; width: number; height: number; glow: SharedValue<number>; spin: SharedValue<number> }) {
  const full = ((gold ? 1.25 : 1) * Math.hypot(width, height)) / GLOW;
  const xml = useMemo(() => {
    const c = GLOW / 2, stop = (at: number, a: number) => `<stop offset="${at}" stop-color="${colour}" stop-opacity="${a}"/>`;
    let rays = '';
    for (let i = 0; gold && i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, wide = i % 2 ? 0.05 : 0.085;
      rays += `M${c} ${c}L${(c + Math.cos(a - wide) * c).toFixed(1)} ${(c + Math.sin(a - wide) * c).toFixed(1)}L${(c + Math.cos(a + wide) * c).toFixed(1)} ${(c + Math.sin(a + wide) * c).toFixed(1)}Z`;
    }
    // Named by its colour: in a browser two drawings on one page share their names.
    const id = `bh${colour.slice(1)}`;
    return `<svg width="${GLOW}" height="${GLOW}" viewBox="0 0 ${GLOW} ${GLOW}"><defs><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${c}" cy="${c}" r="${c}">${stop(0, 0.95)}${stop(0.3, gold ? 0.7 : 0.6)}${stop(0.65, gold ? 0.28 : 0.14)}${stop(1, 0)}</radialGradient></defs><circle cx="${c}" cy="${c}" r="${c}" fill="url(#${id})"/>${rays && `<path d="${rays}" fill="url(#${id})" opacity="0.7"/>`}</svg>`;
  }, [colour, gold]);
  const style = useAnimatedStyle(() => ({ opacity: Math.max(0.004, glow.value), transform: [{ scale: full * (0.45 + 0.55 * glow.value) }, { rotate: `${spin.value * 360}deg` }] }));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.behind, !shown && styles.away]}>
      <Animated.View style={style}><SvgXml xml={xml} width={GLOW} height={GLOW} /></Animated.View>
    </View>
  );
});

/** The silver foil over a pack. Drawn once. */
function Foil({ width, height, title }: { width: number; height: number; title: string }) {
  const lines = [];
  for (let x = -height; x < width; x += 14) lines.push(<Line key={x} x1={x} y1={height} x2={x + height} y2={0} stroke="#FFFFFF" strokeOpacity={0.08} strokeWidth={4} />);
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="foil" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#9CA3AF" />
          <Stop offset="0.45" stopColor="#E5E7EB" />
          <Stop offset="0.55" stopColor="#D1D5DB" />
          <Stop offset="1" stopColor="#6B7280" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill="url(#foil)" />
      {lines}
      {/* Outlines, not SVG text: see `outline`. */}
      <Path d={outline('SCRATCH', width * 0.2, { x: width / 2, y: height * 0.44, anchor: 'middle' }).d} fill="#374151" />
      <Path d={outline(title, width * 0.062, { x: width / 2, y: height * 0.56, anchor: 'middle' }).d} fill="#4B5563" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: NIGHT, paddingHorizontal: space.edge, overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, color: PALE, letterSpacing: 0.5 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  behind: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  away: { opacity: 0 },
  turned: { transform: [{ rotateY: '180deg' }] },
  cut: { overflow: 'hidden' },
  piece: { position: 'absolute', left: 0, top: 0, width: TIP * 2, height: TIP * 2 },
  round: { borderRadius: TIP },
  dud: { opacity: 0.35 },
  dudWord: { alignItems: 'center', justifyContent: 'center' },
  dudText: { fontFamily: fonts.display, fontSize: 72, lineHeight: 76, color: PALE, letterSpacing: 1, transform: [{ rotate: '-12deg' }] },
  foot: { gap: space.sm, minHeight: 96, justifyContent: 'flex-end' },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  center: { textAlign: 'center' },
});
