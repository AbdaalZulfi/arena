import * as Haptics from 'expo-haptics';
import { Sparkles, X } from 'lucide-react-native';
import { memo, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { Modal, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, useAnimatedProps, useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, type SharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, G, Line, LinearGradient, Mask, Path, Rect, Stop } from 'react-native-svg';

import { useOpenPack, type Card, type Pack } from '@/src/core/cards/api';
import { CARD_CORNER, CARD_RATIO, CARD_WIDTH, CardBack, copyOf, KIND_COLOURS, PowerCard } from '@/src/core/cards/PowerCard';
import { Drawn, Glitter, lightXml, noSparks, raysXml, Ring, Sparks, SPARKS, Storm, Swell, type Spark } from '@/src/core/cards/packFx';
import { StageButtons } from '@/src/core/cards/CardViewer';
import { outline } from '@/src/core/cards/outline';
import { fonts, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** How far round the finger the foil comes off (owner 2027-01-01: "my finger should have a bigger radius"; it was 26). */
const TIP = 46;
/** Scratched this much of it, the pack does the rest: two or three strokes (owner: "you don't need to do the whole thing"). */
const ENOUGH = 0.36;
/** How long it rages before it bursts, in ms. It rages on if the server's answer is not here by then. */
const RAGE_MS = 800;
/** A line point nearer than this to the last one adds nothing but work. */
const APART = 4;
const GOLD = '#FCD34D';
/** The card's stage is the night of the card viewer in either theme: light only shows in the dark. */
const NIGHT = '#03050A', PALE = '#F9FAFB', SOFT = '#9CA3AF';
/** The coverage grid the scratching is counted on. */
const COLS = 8;
const ROWS = 12;

/**
 * A pack scratched open (owner 2026-12-18): the foil over the card; scratch it off with a finger. What's
 * inside was decided when the pack was made; the first scratch opens it, the rest only shows it. The pack
 * fights back (owner 2027-01-01): it leans and kicks away from the finger, throws sparks and chips of foil and
 * glows harder from behind, more the further it is scratched. A third of the way it goes wild, bursts into
 * glitter, and the card slams in: the rare one in the kind's colour or the legendary one in gold (even odds), or
 * it was a dud (packs from before 2026-12-18). No cracks or lightning: he had them taken out. Until then only
 * light shows through the scratches, never the card, and nothing is gold before it rages. With less motion
 * asked for, the foil just fades. `trial`: an admin trying it out (PackTrial); nothing is asked of the server.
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
    if (trial) {
      setRarity(trial);
      setWon(true);
      return;
    }
    open.mutate(pack.id, { onSuccess: (p) => { setRarity(p.rarity ?? null); setWon(p.won ?? false); }, onError: () => (started.current = false) });
  };
  const tint = KIND_COLOURS[pack.card.kind] ?? KIND_COLOURS.luck!;
  const legendary = rarity === 'legendary';
  // It has had enough: from here its light is gold if the card is a legendary, and not before, or it would tell.
  const [raging, setRaging] = useState<boolean>(false);

  // The pack's temper. heat: how near it is to bursting; rage: it has had enough; burst: 0 to 1 as the foil flies.
  const clock = useSharedValue<number>(0);
  const heat = useSharedValue<number>(0);
  const rage = useSharedValue<number>(0);
  const burst = useSharedValue<number>(0);
  const held = useSharedValue<number>(0);
  const finger = useSharedValue<{ x: number; y: number }>({ x: cardW / 2, y: cardH / 2 });
  const kick = useSharedValue<number>(0);
  const sparks = useSharedValue<Spark[]>(noSparks());
  const next = useSharedValue<number>(0);
  const flash = useSharedValue<number>(0);
  const storm = useSharedValue<number>(0);
  const goldStorm = useSharedValue<number>(0);
  const quake = useSharedValue<number>(0);
  const rays = useSharedValue<number>(0);
  const turn = useSharedValue<number>(0);
  const light = useSharedValue<number>(0.3);
  const twinkle = useSharedValue<number>(0.5);
  const frames = useFrameCallback((f) => { clock.value = f.timeSinceFirstFrame; }, !still && pack.openedAt == null);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, what: () => void) => { timers.current.push(setTimeout(what, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const thump = (style: Haptics.ImpactFeedbackStyle) => {
    if (Platform.OS !== 'web') void Haptics.impactAsync(style).catch(() => undefined);
  };

  // Raged long enough and the answer is here: it bursts.
  useEffect(() => {
    if (waiting && won !== null) {
      setWaiting(false);
      show();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, won]);
  // No answer: it calms down, and another scratch asks again.
  useEffect(() => {
    if (!open.isError) return;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setWaiting(false);
    setRaging(false);
    rage.value = withTiming(0, { duration: 300 });
    cells.value = cells.value.slice(0, Math.floor(COLS * ROWS * ENOUGH * 0.6));
    heat.value = withTiming(0.6);
    over.value = false;
  }, [open.isError, rage, cells, heat, over]);

  const reveal = () => {
    if (revealed || waiting || rage.value > 0) return;
    start();
    over.value = true;
    if (still) return setWaiting(true);
    setRaging(true);
    heat.value = withTiming(1, { duration: 200 });
    rage.value = withTiming(1, { duration: RAGE_MS, easing: Easing.in(Easing.quad) });
    // A drum roll in the hand: nearer together and harder.
    for (const [ms, style] of [[0, 'Medium'], [170, 'Medium'], [320, 'Medium'], [450, 'Heavy'], [560, 'Heavy'], [650, 'Heavy'], [725, 'Heavy']] as const) later(ms, () => thump(Haptics.ImpactFeedbackStyle[style]));
    later(RAGE_MS, () => setWaiting(true));
  };

  const show = () => {
    over.value = true;
    setRevealed(true);
    if (still) cover.value = 0;
    else {
      cover.value = withTiming(0, { duration: 160 });
      rage.value = withTiming(0, { duration: 60 });
      burst.value = withTiming(1, { duration: legendary ? 1700 : 1300, easing: Easing.linear });
      // A legendary flashes twice more, fainter: never near three a second, which can set off a seizure.
      flash.value = legendary
        ? withSequence(withTiming(0.9, { duration: 50 }), withTiming(0, { duration: 480 }), withTiming(0.3, { duration: 50 }), withTiming(0, { duration: 480 }), withTiming(0.18, { duration: 50 }), withTiming(0, { duration: 500 }))
        : withSequence(withTiming(0.75, { duration: 50 }), withTiming(0, { duration: 420, easing: Easing.out(Easing.quad) }));
      quake.value = withSequence(withTiming(legendary ? 1 : 0.45, { duration: 30 }), withTiming(0, { duration: legendary ? 900 : 450, easing: Easing.out(Easing.quad) }));
      // Wild at first, then it settles: the legendary's gold goes on falling thinly, the rare one's embers go out.
      if (won && legendary) goldStorm.value = withSequence(withTiming(1, { duration: 150 }), withDelay(4200, withTiming(0.4, { duration: 2500 })));
      else if (won) storm.value = withSequence(withTiming(0.9, { duration: 150 }), withDelay(1600, withTiming(0, { duration: 1600 })));
      pop.value = withSequence(withTiming(1.32, { duration: 60 }), withSpring(1, { damping: 13, stiffness: 190 }));
      const speed = legendary ? 620 : 480;
      sparks.value = Array.from({ length: SPARKS }, (_, i) => {
        const a = (i / SPARKS) * Math.PI * 2 + Math.random() * 0.3, v = speed * (0.45 + Math.random() * 0.75);
        return { x: cardW / 2 + Math.cos(a) * cardW * 0.35, y: cardH / 2 + Math.sin(a) * cardH * 0.35, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 140, at: clock.value, life: 900 + Math.random() * 900 };
      });
      // The legendary's rays stay and turn; the rare one's go out.
      if (won) rays.value = legendary ? withTiming(1, { duration: 350 }) : withSequence(withTiming(1, { duration: 200 }), withTiming(0.4, { duration: 2400 }));
      if (won) turn.value = withRepeat(withTiming(1, { duration: 40000, easing: Easing.linear }), -1, false);
      if (won) light.value = withSequence(withTiming(-1.6, { duration: 0 }), withDelay(250, withTiming(1.6, { duration: 1100, easing: Easing.inOut(Easing.quad) })), withTiming(0.3, { duration: 0 }));
      if (legendary) twinkle.value = withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), -1, true);
      if (!legendary) later(3600, () => frames.setActive(false));
      if (legendary) for (const ms of [530, 1060]) later(ms, () => thump(Haptics.ImpactFeedbackStyle.Heavy));
    }
    thump(Haptics.ImpactFeedbackStyle.Heavy);
    later(140, () => {
      if (Platform.OS !== 'web') void Haptics.notificationAsync(won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    });
  };

  const tick = (hot: number, hard: boolean) => thump(hard ? Haptics.ImpactFeedbackStyle.Heavy : hot > 0.5 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
  /** Throws some sparks from a point, away from where the finger is going and up. */
  const spit = (x: number, y: number, many: number, speed: number) => {
    'worklet';
    const all = sparks.value.slice();
    for (let n = 0; n < many; n++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random());
      all[next.value % SPARKS] = { x: x + Math.cos(a) * TIP * 0.6, y: y + Math.sin(a) * TIP * 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.5, at: clock.value, life: 380 + Math.random() * 420 };
      next.value += 1;
    }
    sparks.value = all;
  };
  const scratchAt = (x: number, y: number, first: boolean) => {
    'worklet';
    if (over.value) return;
    const from = first ? { x, y } : finger.value;
    if (!first && Math.hypot(x - from.x, y - from.y) < APART) return;
    line.value += first ? `M${x.toFixed(1)} ${y.toFixed(1)}l0.1 0` : `L${x.toFixed(1)} ${y.toFixed(1)}`;
    finger.value = { x, y };
    if (!still) spit(x, y, 2, 170 + 200 * heat.value);
    // Count the cells the fingertip passed over, all along its way: a fast stroke has few points.
    const seen = cells.value, dx = x - from.x, dy = y - from.y, long = dx * dx + dy * dy;
    let now: number[] | null = null;
    for (let r = 0; r < ROWS; r++) {
      for (let k = 0; k < COLS; k++) {
        const id = r * COLS + k;
        if (seen.includes(id)) continue;
        const cx = ((k + 0.5) * cardW) / COLS, cy = ((r + 0.5) * cardH) / ROWS;
        const t = long > 0 ? Math.min(1, Math.max(0, ((cx - from.x) * dx + (cy - from.y) * dy) / long)) : 0;
        if (Math.hypot(cx - from.x - dx * t, cy - from.y - dy * t) <= TIP) {
          now = now ?? seen.slice();
          now.push(id);
        }
      }
    }
    if (!now) return;
    cells.value = now;
    const was = heat.value, hot = Math.min(1, now.length / (COLS * ROWS * ENOUGH));
    heat.value = hot;
    // Twice on the way it hits back hard; in between it jerks.
    const hard = (was < 0.35 && hot >= 0.35) || (was < 0.7 && hot >= 0.7);
    if (!still && (hard || Math.floor(now.length / 4) !== Math.floor(seen.length / 4))) {
      kick.value = withSequence(withTiming(hard ? 1 : 0.35, { duration: 45 }), withSpring(0, { damping: 7, stiffness: 320 }));
      if (hard) {
        spit(x, y, 12, 420);
        flash.value = withSequence(withTiming(0.22, { duration: 40 }), withTiming(0, { duration: 260 }));
      }
      runOnJS(tick)(hot, hard);
    }
    if (hot >= 1) {
      over.value = true;
      runOnJS(reveal)();
    }
  };

  const scratch = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => {
      runOnJS(start)();
      held.value = withTiming(1, { duration: 120 });
      scratchAt(e.x, e.y, true);
    })
    .onUpdate((e) => scratchAt(e.x, e.y, false))
    .onFinalize(() => { held.value = withTiming(0, { duration: 260 }); });
  const scratched = useAnimatedProps(() => ({ d: line.value }));

  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.value }));
  const cardStyle = useAnimatedStyle(() => {
    // It trembles by itself once it is hot, worse under the finger, and wildly at the end.
    const t = clock.value, shake = cover.value * (heat.value * (0.7 + 1.5 * held.value) + 9 * rage.value);
    const ax = finger.value.x / cardW - 0.5, ay = finger.value.y / cardH - 0.5, lean = held.value * (1 - rage.value) * cover.value;
    return {
      transform: [
        { perspective: 900 },
        { translateX: Math.sin(t * 0.071) * shake - ax * 42 * kick.value },
        { translateY: Math.cos(t * 0.083) * shake * 0.7 - ay * 42 * kick.value },
        { rotateY: `${-ax * 16 * lean}deg` },
        { rotateX: `${ay * 14 * lean}deg` },
        { rotate: `${Math.sin(t * 0.059) * shake * 0.3 + ax * 5 * kick.value}deg` },
        { scale: pop.value * (1 + 0.1 * rage.value + 0.03 * kick.value) },
      ],
    };
  });
  const glowStyle = useAnimatedStyle(() => ({ opacity: cover.value * (0.6 + 0.4 * heat.value) }));
  const whiteStyle = useAnimatedStyle(() => ({ opacity: cover.value * rage.value * rage.value * 0.96 }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));
  const quakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: Math.sin(clock.value * 0.09) * 13 * quake.value }, { translateY: Math.cos(clock.value * 0.075) * 10 * quake.value }] }));
  const name = pack.card.name, shine = raging && legendary ? GOLD : tint.light;
  const foil = useMemo(() => <Foil width={cardW} height={cardH} title={pack.title} scratched={scratched} />, [cardW, cardH, pack.title, scratched]);
  const under = useMemo(() => lightXml(cardW, cardH, tint), [cardW, cardH, tint]);
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} transparent={false}>
      <GestureHandlerRootView style={[styles.root, { paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.lg }]}>
        {/* Both skies and both cards are there from the start, so nothing has to be made when the answer comes: that stopped the finger. */}
        {!still && pack.openedAt == null && (
          <>
            <Sky gold={false} shown={rarity === 'rare'} kind={pack.card.kind} width={width} height={height} clock={clock} storm={storm} rays={rays} turn={turn} />
            <Sky gold shown={legendary} kind={pack.card.kind} width={width} height={height} clock={clock} storm={goldStorm} rays={rays} turn={turn} />
          </>
        )}
        <View style={styles.top}>
          <View style={styles.flex}>
            <Text variant="small" color={SOFT} numberOfLines={1}>{pack.title}</Text>
            <Text fixed style={styles.title} numberOfLines={1}>{revealed ? (won ? (legendary ? `Legendary ${name}` : `${name} is yours`) : 'A dud') : `${name} is inside`}</Text>
          </View>
          <IconButton icon={X} label="Close" onPress={onClose} color={PALE} />
        </View>

        <Animated.View style={[styles.stage, quakeStyle]}>
          <View style={{ width: cardW, height: cardH }}>
            {!still && pack.openedAt == null && <Swell width={cardW} height={cardH} colour={tint.mid} heat={heat} rage={rage} cover={cover} clock={clock} />}
            <Animated.View style={[{ width: cardW, height: cardH }, cardStyle]}>
              {/* What's inside, under the light. */}
              {card && won !== false && (['rare', 'legendary'] as const).filter((r) => pack.openedAt == null || r === (rarity ?? 'rare')).map((r) => (
                <Inside key={r} card={card} rarity={r} width={cardW} light={light} twinkle={twinkle} shown={(rarity ?? 'rare') === r} told={revealed} />
              ))}
              {(won === false || !card) && <View style={styles.dud}><CardBack width={cardW} /></View>}
              {revealed && won === false && (
                <View style={[StyleSheet.absoluteFill, styles.dudWord]} pointerEvents="none">
                  <Text fixed style={styles.dudText}>Dud</Text>
                </View>
              )}
              {pack.openedAt == null && (
                <GestureDetector gesture={scratch}>
                  <Animated.View style={[StyleSheet.absoluteFill, styles.cut, coverStyle]} pointerEvents={revealed ? 'none' : 'auto'}
                    accessible accessibilityLabel={`A sealed pack for ${name}. Scratch it`}>
                    <View style={[StyleSheet.absoluteFill, { backgroundColor: tint.dark }]} />
                    <Animated.View style={[StyleSheet.absoluteFill, glowStyle]}><Drawn xml={under} width={cardW} height={cardH} /></Animated.View>
                    <View style={StyleSheet.absoluteFill}>{foil}</View>
                    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF' }, whiteStyle]} />
                  </Animated.View>
                </GestureDetector>
              )}
            </Animated.View>
            {!still && pack.openedAt == null && (
              <>
                <Glitter width={cardW} height={cardH} colour={shine} burst={burst} />
                {(legendary ? [0, 0.12, 0.26] : [0]).map((after) => <Ring key={after} size={cardW} top={(cardH - cardW) / 2} colour={shine} after={after} burst={burst} />)}
                <Sparks sparks={sparks} clock={clock} colour={shine} />
              </>
            )}
          </View>
        </Animated.View>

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
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: shine }, flashStyle]} />
      </GestureHandlerRootView>
    </Modal>
  );
}

/** One of the two copies that may be inside. Nothing says which it is, a screen reader included, until it is out. */
const Inside = memo(function Inside({ card, rarity, width, light, twinkle, shown, told }: { card: Card; rarity: string; width: number; light: SharedValue<number>; twinkle: SharedValue<number>; shown: boolean; told: boolean }) {
  const quiet = !shown || !told;
  // Kept as it is when only `told` changes: that is the moment of the burst.
  const face = useMemo(() => <PowerCard card={copyOf(card, rarity)} width={width} light={light} twinkle={twinkle} />, [card, rarity, width, light, twinkle]);
  return (
    <View style={[StyleSheet.absoluteFill, !shown && styles.away]} aria-hidden={quiet} accessibilityElementsHidden={quiet} importantForAccessibility={quiet ? 'no-hide-descendants' : 'auto'}>
      {face}
    </View>
  );
});

/** The whole screen behind the card as it comes out: turning rays and the storm (packFx), gold or in the kind's colour. */
const Sky = memo(function Sky({ gold, shown, kind, width, height, clock, storm, rays, turn }: {
  gold: boolean; shown: boolean; kind: string; width: number; height: number;
  clock: SharedValue<number>; storm: SharedValue<number>; rays: SharedValue<number>; turn: SharedValue<number>;
}) {
  const tint = KIND_COLOURS[kind] ?? KIND_COLOURS.luck!, size = Math.round(Math.hypot(width, height) * 1.05);
  const xml = useMemo(() => raysXml(size, gold ? '#F59E0B' : tint.mid, gold ? 0.75 : 0.5), [size, gold, tint]);
  const colours = useMemo(() => (gold ? [GOLD, '#FDE68A', '#F59E0B', '#FFFFFF'] : [tint.light, tint.mid, tint.ink]), [gold, tint]);
  const front = useAnimatedStyle(() => ({ opacity: rays.value, transform: [{ rotate: `${turn.value * 360}deg` }, { scale: 0.6 + 0.4 * Math.min(1, rays.value * 1.4) }] }));
  const back = useAnimatedStyle(() => ({ opacity: rays.value * 0.8, transform: [{ rotate: `${-turn.value * 720}deg` }, { scale: 1.25 }] }));
  const box = { width: size, height: size };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.sky, !shown && styles.away]}>
      {gold && <Animated.View style={[styles.behind, box, back]}><Drawn xml={xml} width={size} height={size} /></Animated.View>}
      <Animated.View style={[styles.behind, box, front]}><Drawn xml={xml} width={size} height={size} /></Animated.View>
      <Storm width={width} height={height} clock={clock} storm={storm} colours={colours} rain={gold} />
    </View>
  );
});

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
  root: { flex: 1, backgroundColor: NIGHT, paddingHorizontal: space.edge },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, color: PALE, letterSpacing: 0.5 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sky: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  behind: { position: 'absolute' },
  away: { opacity: 0 },
  // The shape of the card, so that the light keeps to its corners.
  cut: { overflow: 'hidden', borderRadius: CARD_CORNER },
  dud: { opacity: 0.35 },
  dudWord: { alignItems: 'center', justifyContent: 'center' },
  dudText: { fontFamily: fonts.display, fontSize: 72, lineHeight: 76, color: PALE, letterSpacing: 1, transform: [{ rotate: '-12deg' }] },
  foot: { gap: space.sm, minHeight: 96, justifyContent: 'flex-end' },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  center: { textAlign: 'center' },
});
