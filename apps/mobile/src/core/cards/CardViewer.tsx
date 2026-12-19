import { Info, X } from 'lucide-react-native';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  type SharedValue,
  SensorType,
  useAnimatedReaction,
  useAnimatedSensor,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';

import { type Card } from '@/src/core/cards/api';
import { BrokenCard } from '@/src/core/cards/BrokenCard';
import { CARD_RATIO, CardBack, finishOf, KIND_COLOURS, PowerCard } from '@/src/core/cards/PowerCard';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

/**
 * How to get a card, in two plain lines. No odds (owner 2026-12-18: "if you win a title, you get the power
 * up that's linked to it"): the title's champion always gets it.
 */
export function howToGetIt(card: Card): [string, string] {
  return [
    `Win ${card.title} and scratch its pack.`,
    `It's always inside. If someone holds it, you take it.`,
  ];
}

/**
 * A card opened full screen, like holding it (user decision 2026-12-17): it flies in and a shine sweeps
 * over it; drag it or tilt the phone and the foil and the gleam follow; tap it to flip it over. The info
 * button says how to get it. mine: where you won it (My power cards).
 */
export function CardViewer({ card, mine, onClose, action }: { card: Card | null; mine?: string | null; onClose: () => void; action?: StageAction }) {
  return (
    <Modal visible={!!card} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.root}>
        {card && <CardStage key={card.id} card={card} mine={mine} onClose={onClose} footer={action ? <StageButtons actions={[action]} /> : undefined} />}
      </GestureHandlerRootView>
    </Modal>
  );
}

export interface StageAction {
  label: string;
  onPress: () => void;
  quiet?: boolean;
  busy?: boolean;
}

/** One or two buttons under a card on its stage: the first is the main one. */
export function StageButtons({ actions }: { actions: StageAction[] }) {
  return (
    <View style={styles.buttons}>
      {actions.map((a) => (
        <Pressable key={a.label} accessibilityRole="button" accessibilityLabel={a.label} accessibilityState={{ busy: !!a.busy }} disabled={a.busy}
          onPress={a.onPress} style={({ pressed }) => [styles.button, a.quiet ? styles.buttonQuiet : styles.buttonMain, (pressed || a.busy) && styles.pressed]}>
          <Text fixed style={[styles.buttonText, !a.quiet && styles.buttonTextMain]}>{a.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * A card on its stage, full screen. title: a line above it ("Rauf played"); line: one under it (what the
 * card did); footer: buttons in place of the flip hint and the info button. broken: a defence stopped it,
 * so it cracks and comes apart in front of you (any defence, any card).
 */
export function CardStage({ card, mine, onClose, title, line, footer, broken, big }: {
  card: Card;
  mine?: string | null;
  /** Left out: nothing closes it but its footer (a card waiting on you has to be answered or let go). */
  onClose?: () => void;
  title?: string;
  line?: string;
  footer?: ReactNode;
  broken?: boolean;
  /** As big as the screen allows (someone watching a match: nothing to press, so the card has the room). */
  big?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // Tablets and desktops have the room for a bigger card (owner 2026-12-19: "it can be made bigger"): less
  // air kept around it and a higher limit; a short window is still what decides.
  const { wide } = useLayout();
  const room = (wide ? 96 : 170) + (title ? 50 : 0) + (line ? 50 : 0) + (footer ? 70 : 0);
  const cardW = Math.floor(Math.min(width - 56, (height - insets.top - insets.bottom - room) / CARD_RATIO, wide || big ? 560 : 400));
  const [info, setInfo] = useState<boolean>(false);

  const enter = useSharedValue<number>(0);
  const flip = useSharedValue<number>(0);
  const tiltX = useSharedValue<number>(0);
  const tiltY = useSharedValue<number>(0);
  const dragging = useSharedValue<number>(0);
  const sweep = useSharedValue<number>(-1.8);
  const twinkle = useSharedValue<number>(0);
  const spin = useSharedValue<number>(0);
  const broke = useSharedValue<number>(0);
  const light = useDerivedValue<number>(() => sweep.value + tiltX.value * 1.3 + tiltY.value * 0.35);

  useEffect(() => {
    const wave = Easing.inOut(Easing.sin);
    enter.value = withSpring(1, { damping: 13, stiffness: 110, mass: 0.9 });
    sweep.value = withSequence(
      withDelay(280, withTiming(1.9, { duration: 1100, easing: Easing.out(Easing.cubic) })),
      withTiming(0.55, { duration: 900, easing: wave }),
      withRepeat(withSequence(withTiming(-0.55, { duration: 3000, easing: wave }), withTiming(0.55, { duration: 3000, easing: wave })), -1),
    );
    twinkle.value = withRepeat(withTiming(1, { duration: 1300, easing: wave }), -1, true);
    spin.value = withRepeat(withTiming(360, { duration: 30000, easing: Easing.linear }), -1);
  }, [enter, sweep, twinkle, spin]);

  const pan = Gesture.Pan()
    .minDistance(4)
    .onBegin(() => {
      dragging.value = 1;
    })
    .onUpdate((e) => {
      tiltX.value = Math.max(-1, Math.min(1, e.translationX / 140));
      tiltY.value = Math.max(-1, Math.min(1, e.translationY / 180));
    })
    .onFinalize(() => {
      dragging.value = 0;
      tiltX.value = withSpring(0, { damping: 12 });
      tiltY.value = withSpring(0, { damping: 12 });
    });
  const tap = Gesture.Tap().enabled(!broken).onEnd(() => {
    flip.value = withSpring(flip.value > 0.5 ? 0 : 1, { damping: 15, stiffness: 80 });
  });
  const gesture = Gesture.Race(pan, tap);

  const cardStyle = useAnimatedStyle(() => {
    const e = enter.value;
    return {
      opacity: Math.min(1, e * 1.6),
      transform: [
        { perspective: 1200 },
        { translateY: (1 - e) * 120 },
        { scale: 0.5 + 0.5 * e },
        { rotateY: `${flip.value * 180 + tiltX.value * 16 - (1 - e) * 40}deg` },
        { rotateX: `${-tiltY.value * 12 + (1 - e) * 18}deg` },
      ],
    };
  });
  const frontStyle = useAnimatedStyle(() => ({ opacity: flip.value * 180 + tiltX.value * 16 < 90 ? 1 : 0 }));
  const backStyle = useAnimatedStyle(() => ({ opacity: flip.value * 180 + tiltX.value * 16 < 90 ? 0 : 1 }));
  const haloStyle = useAnimatedStyle(() => ({
    // The light behind a card goes out as it breaks.
    opacity: enter.value * (0.75 + 0.25 * twinkle.value) * (1 - Math.min(1, Math.max(0, broke.value))),
    transform: [{ rotate: `${spin.value}deg` }, { scale: 0.6 + 0.4 * enter.value }],
  }));
  const chromeStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, enter.value - 0.4) / 0.6 }));

  const haloSize = cardW * 2.3;
  const halo = useMemo(() => haloXml(card, haloSize), [card, haloSize]);
  const [line1, line2] = howToGetIt(card);

  return (
    <View style={styles.root}>
      {onClose && <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill} />}
      {Platform.OS !== 'web' && <PhoneTilt x={tiltX} y={tiltY} dragging={dragging} />}
      <View pointerEvents="box-none" style={styles.centre}>
        {title && <Animated.Text style={[styles.title, chromeStyle]}>{title}</Animated.Text>}
        <View pointerEvents="box-none" style={styles.stage}>
        <Animated.View pointerEvents="none" style={[styles.halo, { width: haloSize, height: haloSize }, haloStyle]}>
          <SvgXml xml={halo} width={haloSize} height={haloSize} />
        </Animated.View>
        <GestureDetector gesture={gesture}>
          <Animated.View accessible accessibilityRole="button" accessibilityLabel={broken ? `${card.name}, stopped.` : `${card.name}. ${card.description} Tap to flip it over.`}
            style={[{ width: cardW, height: cardW * CARD_RATIO }, cardStyle]}>
            <Animated.View style={[StyleSheet.absoluteFill, frontStyle]}>
              {broken ? (
                <BrokenCard width={cardW} broke={broke}>
                  <PowerCard card={card} width={cardW} light={light} twinkle={twinkle} dead={broke} />
                </BrokenCard>
              ) : (
                <PowerCard card={card} width={cardW} light={light} twinkle={twinkle} />
              )}
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, styles.mirrored, backStyle]}>
              <CardBack width={cardW} light={light} />
            </Animated.View>
          </Animated.View>
        </GestureDetector>
        </View>
        {line && <Animated.Text style={[styles.line, chromeStyle]}>{line}</Animated.Text>}
      </View>

      <Animated.View pointerEvents="box-none" style={[styles.top, { top: insets.top + space.sm }, chromeStyle]}>
        {onClose && <IconButton icon={X} label="Close" onPress={onClose} color="#E5E7EB" />}
      </Animated.View>

      <Animated.View pointerEvents="box-none" style={[styles.bottom, { bottom: insets.bottom + space.md }, chromeStyle]}>
        {info && (
          <Pressable onPress={() => setInfo(false)} accessibilityRole="text" style={styles.info}>
            {mine !== undefined && <Text fixed style={styles.infoStrong}>{mine ? `You won it in ${mine}.` : 'You have it.'}</Text>}
            <Text fixed style={styles.infoHead}>How to get it</Text>
            <Text fixed style={styles.infoText}>{line1}</Text>
            <Text fixed style={styles.infoMuted}>{line2}</Text>
          </Pressable>
        )}
        {/* A broken card can't be flipped or looked up: nothing under it but what's passed in. */}
        {footer ?? (broken ? null : (
          <View style={styles.bottomRow}>
            <Text fixed style={styles.hint}>Tap to flip it</Text>
            <IconButton icon={Info} label={info ? 'Hide how to get it' : 'How to get it'} onPress={() => setInfo((v) => !v)} color={info ? colors.accent : '#E5E7EB'} />
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

/** On a phone, tilting it moves the light (gravity, relative to how it was held when the card opened). */
function PhoneTilt({ x, y, dragging }: { x: SharedValue<number>; y: SharedValue<number>; dragging: SharedValue<number> }) {
  const gravity = useAnimatedSensor(SensorType.GRAVITY, { interval: 'auto' });
  const base = useSharedValue<{ x: number; y: number } | null>(null);
  useAnimatedReaction(
    () => gravity.sensor.value,
    (v) => {
      if (dragging.value === 1) return;
      if (!base.value) {
        base.value = { x: v.x, y: v.y };
        return;
      }
      const tx = Math.max(-1, Math.min(1, -(v.x - base.value.x) / 3.2));
      const ty = Math.max(-1, Math.min(1, (v.y - base.value.y) / 3.2));
      x.value = x.value * 0.8 + tx * 0.2;
      y.value = y.value * 0.8 + ty * 0.2;
    },
  );
  return null;
}

/** The light behind the card: rarer, brighter. Legendary gets turning gold rays. */
function haloXml(card: Card, size: number): string {
  const m = KIND_COLOURS[card.kind] ?? KIND_COLOURS.luck!;
  const c = size / 2;
  const rays = (n: number, colour: (i: number) => string, a: number, w: number) => {
    let out = '';
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      out += `<path d="M${c} ${c}L${(c + Math.cos(t - w) * c).toFixed(1)} ${(c + Math.sin(t - w) * c).toFixed(1)}L${(c + Math.cos(t + w) * c).toFixed(1)} ${(c + Math.sin(t + w) * c).toFixed(1)}Z" fill="${colour(i)}" opacity="${a}"/>`;
    }
    return out;
  };
  const glow = (colour: string, a: number, r = 0.5) =>
    `<radialGradient id="h" cx="50%" cy="50%" r="${r * 100}%"><stop offset="0" stop-color="${colour}" stop-opacity="${a}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient>`;
  const fade = `<radialGradient id="f" cx="50%" cy="50%" r="50%"><stop offset="0.25" stop-color="#03050A" stop-opacity="0"/><stop offset="1" stop-color="#03050A" stop-opacity="1"/></radialGradient>`;
  let body: string;
  let defs: string;
  switch (finishOf(card)) {
    case 'ghost':
      defs = glow('#E0F2FE', 0.36) + fade;
      body = rays(28, (i) => (i % 2 ? '#F8FAFC' : '#94A3B8'), 0.22, 0.05) + `<rect width="${size}" height="${size}" fill="url(#h)"/>`;
      break;
    case 'legendary':
      defs = glow('#F59E0B', 0.42) + fade;
      body = rays(28, (i) => (i % 2 ? '#FCD34D' : '#B45309'), 0.3, 0.05) + `<rect width="${size}" height="${size}" fill="url(#h)"/>`;
      break;
    case 'epic':
      defs = glow(m.mid, 0.5) + fade;
      body = rays(16, () => m.light, 0.1, 0.04) + `<rect width="${size}" height="${size}" fill="url(#h)"/>`;
      break;
    case 'rare':
      defs = glow('#E5E7EB', 0.2) + fade;
      body = `<rect width="${size}" height="${size}" fill="url(#h)"/>`;
      break;
    default:
      defs = glow(m.mid, 0.16) + fade;
      body = `<rect width="${size}" height="${size}" fill="url(#h)"/>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><defs>${defs}</defs>${body}<rect width="${size}" height="${size}" fill="url(#f)"/></svg>`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(3,5,10,0.96)' },
  centre: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute' },
  stage: { alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, letterSpacing: 0.6, color: '#F9FAFB', textAlign: 'center', marginBottom: space.lg, paddingHorizontal: space.lg },
  line: { fontSize: 15, lineHeight: 21, color: '#D1D5DB', textAlign: 'center', marginTop: space.lg, paddingHorizontal: space.section, maxWidth: 440 },
  buttons: { flexDirection: 'row', gap: space.sm, alignSelf: 'stretch', maxWidth: 440, width: '100%', marginLeft: 'auto', marginRight: 'auto' },
  button: { flex: 1, height: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.lg },
  buttonMain: { backgroundColor: colors.accent },
  buttonQuiet: { borderWidth: 1, borderColor: '#374151' },
  buttonText: { fontFamily: fonts.bold, fontSize: 16, color: '#E5E7EB' },
  buttonTextMain: { color: colors.onAccent },
  pressed: { opacity: 0.8 },
  mirrored: { transform: [{ rotateY: '180deg' }] },
  top: { position: 'absolute', right: space.md },
  bottom: { position: 'absolute', left: space.lg, right: space.md, gap: space.sm, alignItems: 'flex-end' },
  bottomRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', justifyContent: 'space-between' },
  hint: { fontSize: 13, color: '#6B7280' },
  info: { alignSelf: 'stretch', maxWidth: 420, marginLeft: 'auto', padding: space.lg, gap: space.xs, borderRadius: 12, backgroundColor: '#111827', borderWidth: 1, borderColor: '#1F2937' },
  infoHead: { fontFamily: fonts.bold, fontSize: 15, color: '#F9FAFB' },
  infoStrong: { fontFamily: fonts.bold, fontSize: 15, color: colors.accent, marginBottom: space.xs },
  infoText: { fontSize: 15, lineHeight: 21, color: '#E5E7EB' },
  infoMuted: { fontSize: 13, lineHeight: 19, color: '#9CA3AF' },
});
