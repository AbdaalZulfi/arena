import * as Haptics from 'expo-haptics';
import { Sparkles, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { Modal, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, G, Line, LinearGradient, Mask, Path, Rect, Stop } from 'react-native-svg';

import { useOpenPack, type Card, type Pack } from '@/src/core/cards/api';
import { CARD_CORNER, CARD_RATIO, CARD_WIDTH, CardBack, copyOf, PowerCard } from '@/src/core/cards/PowerCard';
import { outline } from '@/src/core/cards/outline';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** How big a fingertip scratches. */
const TIP = 26;
/** Scratched this much of it, the rest falls away by itself. */
const ENOUGH = 0.5;
/** The coverage grid the scratching is counted on. */
const COLS = 8;
const ROWS = 12;

/**
 * A pack scratched open (owner 2026-12-18): the foil over the card; scratch it off with a finger. What's
 * inside was decided when the pack was made; the first scratch opens it, the rest only shows it. Halfway scratched, the rest falls away: the card is yours,
 * the rare one or the legendary one (even odds, owner 2027-01-01), or it was a dud (packs from before 2026-12-18).
 */
export function ScratchPack({ leagueId, pack, card, onClose }: { leagueId: number; pack: Pack; card: Card | undefined; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const open = useOpenPack(leagueId);
  const cardW = Math.min(width - space.edge * 2, 300);
  const cardH = Math.round(cardW * CARD_RATIO);

  const [revealed, setRevealed] = useState<boolean>(pack.openedAt != null);
  const [won, setWon] = useState<boolean | null>(pack.won ?? null);
  const [rarity, setRarity] = useState<string | null>(pack.rarity ?? null);
  // The scratching lives on the UI thread (owner 2026-12-18: it wasn't smooth): one thick line that grows
  // under the finger, and the cells it has covered. React hears of it only when enough is scratched.
  const line = useSharedValue<string>('');
  const cells = useSharedValue<number[]>([]);
  const over = useSharedValue<boolean>(pack.openedAt != null);
  const cover = useSharedValue<number>(pack.openedAt != null ? 0 : 1);
  const pop = useSharedValue<number>(1);

  // Opened on the first scratch (not when the screen shows: closing it unscratched leaves it sealed).
  // The answer was fixed when the pack was made; it's asked for once.
  const started = useRef<boolean>(pack.openedAt != null);
  const [waiting, setWaiting] = useState<boolean>(false);
  const start = () => {
    if (started.current) return;
    started.current = true;
    open.mutate(pack.id, { onSuccess: (p) => { setRarity(p.rarity ?? null); setWon(p.won ?? false); }, onError: () => (started.current = false) });
  };
  // Scratched enough (or all) before the answer came: it falls away as soon as it's here.
  useEffect(() => {
    if (waiting && won !== null) {
      setWaiting(false);
      show();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, won]);

  const reveal = () => {
    if (revealed) return;
    start();
    if (won === null) return setWaiting(true);
    show();
  };

  const show = () => {
    over.value = true;
    setRevealed(true);
    cover.value = withTiming(0, { duration: still ? 0 : 450, easing: Easing.out(Easing.cubic) });
    if (!still) pop.value = withSequence(withTiming(1.06, { duration: 180 }), withSpring(1, { damping: 9, stiffness: 160 }));
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
    }
  };

  const tick = () => {
    if (Platform.OS !== 'web') void Haptics.selectionAsync();
  };
  const scratchAt = (x: number, y: number, first: boolean) => {
    'worklet';
    if (over.value) return;
    line.value += first ? `M${x.toFixed(1)} ${y.toFixed(1)}l0.1 0` : `L${x.toFixed(1)} ${y.toFixed(1)}`;
    // Count the cells under the fingertip.
    const seen = cells.value;
    let next: number[] | null = null;
    for (let r = 0; r < ROWS; r++) {
      for (let k = 0; k < COLS; k++) {
        const cx = ((k + 0.5) * cardW) / COLS;
        const cy = ((r + 0.5) * cardH) / ROWS;
        const id = r * COLS + k;
        if (Math.hypot(cx - x, cy - y) <= TIP && !seen.includes(id) && !(next && next.includes(id))) {
          next = next ?? seen.slice();
          next.push(id);
        }
      }
    }
    if (!next) return;
    cells.value = next;
    if (next.length % 4 === 0) runOnJS(tick)();
    if (next.length / (COLS * ROWS) >= ENOUGH) {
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
  const scratched = useAnimatedProps(() => ({ d: line.value }));

  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.value }));
  const cardStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const name = pack.card.name, legendary = rarity === 'legendary';

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} transparent={false}>
      <GestureHandlerRootView style={[styles.root, { paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.lg }]}>
        <View style={styles.top}>
          <View style={styles.flex}>
            <Text variant="small" muted numberOfLines={1}>{pack.title}</Text>
            <Text fixed style={styles.title} numberOfLines={1}>{revealed ? (won ? (legendary ? `Legendary ${name}` : `${name} is yours`) : 'A dud') : `${name} is inside`}</Text>
          </View>
          <IconButton icon={X} label="Close" onPress={onClose} />
        </View>

        <View style={styles.stage}>
          <Animated.View style={[{ width: cardW, height: cardH }, cardStyle]}>
            {/* What's inside, under the foil. */}
            {won && card ? <PowerCard card={copyOf(card, rarity)} width={cardW} /> : <View style={styles.dud}><CardBack width={cardW} /></View>}
            {revealed && won === false && (
              <View style={[StyleSheet.absoluteFill, styles.dudWord]} pointerEvents="none">
                <Text fixed style={styles.dudText}>Dud</Text>
              </View>
            )}
            <GestureDetector gesture={scratch}>
              <Animated.View style={[StyleSheet.absoluteFill, coverStyle]} pointerEvents={revealed ? 'none' : 'auto'}
                accessible accessibilityLabel={`A sealed pack for ${name}. Scratch it`}>
                <Foil width={cardW} height={cardH} title={pack.title} scratched={scratched} />
              </Animated.View>
            </GestureDetector>
          </Animated.View>
        </View>

        <View style={styles.foot}>
          {revealed ? (
            <>
              <Text muted style={styles.center}>{!won ? 'Win another title for another go.' : legendary ? 'The legendary one. Play it in your next tournament.' : 'The rare one. Defend the title for another go at the legendary.'}</Text>
              <Button title="Done" onPress={onClose} />
            </>
          ) : open.isError ? (
            <Text style={styles.center} color={colors.danger}>{(open.error as Error).message}</Text>
          ) : (
            <View style={styles.hint}>
              <Text muted>Rare or legendary? Scratch it with your finger</Text>
              <IconButton icon={Sparkles} label="Scratch it all" onPress={reveal} disabled={waiting} />
            </View>
          )}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** The silver foil over a pack, with what's been scratched off it: one thick line, drawn on the UI thread. */
function Foil({ width, height, title, scratched }: { width: number; height: number; title: string; scratched: ComponentProps<typeof AnimatedPath>['animatedProps'] }) {
  const lines = useMemo(() => {
    const out = [];
    for (let x = -height; x < width; x += 14) out.push(<Line key={x} x1={x} y1={height} x2={x + height} y2={0} stroke="#FFFFFF" strokeOpacity={0.08} strokeWidth={4} />);
    return out;
  }, [width, height]);
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="foil" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#9CA3AF" />
          <Stop offset="0.45" stopColor="#E5E7EB" />
          <Stop offset="0.55" stopColor="#D1D5DB" />
          <Stop offset="1" stopColor="#6B7280" />
        </LinearGradient>
        <Mask id="scratched" x="0" y="0" width={width} height={height} maskUnits="userSpaceOnUse">
          <Rect x="0" y="0" width={width} height={height} fill="white" />
          <AnimatedPath animatedProps={scratched} stroke="black" strokeWidth={TIP * 2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Mask>
      </Defs>
      <G mask="url(#scratched)">
        <Rect x="0" y="0" width={width} height={height} rx={(CARD_CORNER * width) / CARD_WIDTH} fill="url(#foil)" />
        {lines}
        {/* Outlines, not SVG text: see `outline`. */}
        <Path d={outline('SCRATCH', width * 0.2, { x: width / 2, y: height * 0.44, anchor: 'middle' }).d} fill="#374151" />
        <Path d={outline(title, width * 0.062, { x: width / 2, y: height * 0.56, anchor: 'middle' }).d} fill="#4B5563" />
      </G>
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.edge },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, color: colors.text, letterSpacing: 0.5 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dud: { opacity: 0.35 },
  dudWord: { alignItems: 'center', justifyContent: 'center' },
  dudText: { fontFamily: fonts.display, fontSize: 72, lineHeight: 76, color: colors.text, letterSpacing: 1, transform: [{ rotate: '-12deg' }] },
  foot: { gap: space.sm, minHeight: 96, justifyContent: 'flex-end' },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  center: { textAlign: 'center' },
});
