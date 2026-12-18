import * as Haptics from 'expo-haptics';
import { Sparkles, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Modal, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, Line, LinearGradient, Mask, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { useOpenPack, type Card, type Pack } from '@/src/core/cards/api';
import { CARD_RATIO, CardBack, PowerCard } from '@/src/core/cards/PowerCard';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

/** How big a fingertip scratches. */
const TIP = 26;
/** Scratched this much of it, the rest falls away by itself. */
const ENOUGH = 0.5;
/** The coverage grid the scratching is counted on. */
const COLS = 8;
const ROWS = 12;

/**
 * A pack scratched open (owner 2026-12-18): the foil over the card; scratch it off with a finger. What's
 * inside was decided when the pack was made; the first scratch opens it, the rest only shows it. Halfway scratched, the rest falls away: the card is yours, or it was a dud.
 */
export function ScratchPack({ leagueId, pack, card, onClose }: { leagueId: number; pack: Pack; card: Card | undefined; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const open = useOpenPack(leagueId);
  const cardW = Math.min(width - space.edge * 2, 300);
  const cardH = Math.round(cardW * CARD_RATIO);

  const [points, setPoints] = useState<{ x: number; y: number }[]>([]);
  const [revealed, setRevealed] = useState<boolean>(pack.openedAt != null);
  const [won, setWon] = useState<boolean | null>(pack.won ?? null);
  const hit = useRef<Set<number>>(new Set());
  const cover = useSharedValue<number>(pack.openedAt != null ? 0 : 1);
  const pop = useSharedValue<number>(1);

  // Opened on the first scratch (not when the screen shows: closing it unscratched leaves it sealed).
  // The answer was fixed when the pack was made; it's asked for once.
  const started = useRef<boolean>(pack.openedAt != null);
  const [waiting, setWaiting] = useState<boolean>(false);
  const start = () => {
    if (started.current) return;
    started.current = true;
    open.mutate(pack.id, { onSuccess: (p) => setWon(p.won ?? false), onError: () => (started.current = false) });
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
    setRevealed(true);
    cover.value = withTiming(0, { duration: still ? 0 : 450, easing: Easing.out(Easing.cubic) });
    if (!still) pop.value = withSequence(withTiming(1.06, { duration: 180 }), withSpring(1, { damping: 9, stiffness: 160 }));
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
    }
  };

  const scratchAt = (x: number, y: number) => {
    if (revealed) return;
    start();
    setPoints((ps) => {
      const last = ps[ps.length - 1];
      if (last && Math.hypot(last.x - x, last.y - y) < 6) return ps;
      return [...ps, { x, y }];
    });
    // Count the cells under the fingertip.
    const before = hit.current.size;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cx = ((c + 0.5) * cardW) / COLS;
        const cy = ((r + 0.5) * cardH) / ROWS;
        if (Math.hypot(cx - x, cy - y) <= TIP) hit.current.add(r * COLS + c);
      }
    }
    if (hit.current.size > before && Platform.OS !== 'web' && hit.current.size % 4 === 0) void Haptics.selectionAsync();
    if (hit.current.size / (COLS * ROWS) >= ENOUGH) reveal();
  };

  const scratch = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .onBegin((e) => scratchAt(e.x, e.y))
    .onUpdate((e) => scratchAt(e.x, e.y));

  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.value }));
  const cardStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const holes = useMemo(() => points.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={TIP} fill="black" />), [points]);
  const name = pack.card.name;

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} transparent={false}>
      <GestureHandlerRootView style={[styles.root, { paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.lg }]}>
        <View style={styles.top}>
          <View style={styles.flex}>
            <Text variant="small" muted numberOfLines={1}>{pack.title}</Text>
            <Text fixed style={styles.title} numberOfLines={1}>{revealed ? (won ? `${name} is yours` : 'A dud') : `Is ${name} inside?`}</Text>
          </View>
          <IconButton icon={X} label="Close" onPress={onClose} />
        </View>

        <View style={styles.stage}>
          <Animated.View style={[{ width: cardW, height: cardH }, cardStyle]}>
            {/* What's inside, under the foil. */}
            {won && card ? <PowerCard card={card} width={cardW} /> : <View style={styles.dud}><CardBack width={cardW} /></View>}
            {revealed && won === false && (
              <View style={[StyleSheet.absoluteFill, styles.dudWord]} pointerEvents="none">
                <Text fixed style={styles.dudText}>Dud</Text>
              </View>
            )}
            <GestureDetector gesture={scratch}>
              <Animated.View style={[StyleSheet.absoluteFill, coverStyle]} pointerEvents={revealed ? 'none' : 'auto'}
                accessible accessibilityLabel={`A sealed pack for ${name}. Scratch it`}>
                <Foil width={cardW} height={cardH} title={pack.title} holes={holes} />
              </Animated.View>
            </GestureDetector>
          </Animated.View>
        </View>

        <View style={styles.foot}>
          {revealed ? (
            <>
              <Text muted style={styles.center}>{won ? 'Play it in your next tournament.' : 'Win another title for another go.'}</Text>
              <Button title="Done" onPress={onClose} />
            </>
          ) : open.isError ? (
            <Text style={styles.center} color={colors.danger}>{(open.error as Error).message}</Text>
          ) : (
            <View style={styles.hint}>
              <Text muted>Scratch it with your finger</Text>
              <IconButton icon={Sparkles} label="Scratch it all" onPress={reveal} disabled={waiting} />
            </View>
          )}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** The silver foil over a pack, with the holes scratched in it. */
function Foil({ width, height, title, holes }: { width: number; height: number; title: string; holes: ReactNode }) {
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
          {holes}
        </Mask>
      </Defs>
      <G mask="url(#scratched)">
        <Rect x="0" y="0" width={width} height={height} rx={14} fill="url(#foil)" />
        {lines}
        <SvgText x={width / 2} y={height * 0.44} fontSize={width * 0.2} fontFamily={fonts.display} fill="#374151" textAnchor="middle">SCRATCH</SvgText>
        <SvgText x={width / 2} y={height * 0.56} fontSize={width * 0.062} fontFamily={fonts.display} fill="#4B5563" textAnchor="middle">{title.toUpperCase()}</SvgText>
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
