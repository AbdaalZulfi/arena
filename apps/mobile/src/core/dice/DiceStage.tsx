import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import * as Haptics from 'expo-haptics';
import { Skull, Swords } from 'lucide-react-native';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BackHandler, PixelRatio, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as THREE from 'three';

import { StageButtons } from '@/src/core/cards/CardViewer';
import { createDice, type Dice, type Kind } from '@/src/core/dice/engine';
import { diceHost, doneDice, type DiceAsk } from '@/src/core/dice/host';
import { loadPictures } from '@/src/core/dice/pictures';
import { diceSounds, readySounds, restSounds } from '@/src/core/dice/sounds';
import { fonts, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

// The stage is always dark, whatever the app's theme: the same night the cards are shown on.
const NIGHT = '#05070D', PALE = '#F9FAFB', GREY = '#9CA3AF', FAINT = '#6B7280';
const GLOW: Record<Kind, string> = { sum: '#1e9bff', dud: '#ff4a3d', lucky: '#cfe0ff' };
// While the stage waits out of sight it must not take a tap meant for the app under it. A phone is told so
// with pointerEvents; a browser's canvas takes clicks regardless, so there the stage is also made hidden.
const OUT_OF_REACH = Platform.OS === 'web' ? ({ visibility: 'hidden' } as object) : null;

/**
 * Where the dice live: once, over the whole app (the root layout holds this). Nothing is here until the
 * dice are wanted or being got ready (host.ts); then the stage is mounted, out of sight until it is shown.
 */
export function DiceHost() {
  const { ask, warm } = useSyncExternalStore(diceHost.subscribe, diceHost.get, diceHost.get);
  return ask || warm ? <DiceStage ask={ask} /> : null;
}

/**
 * The Lucky Lives dice roll, full screen (PLAN.md 3.9): three dice hang over a table; tap and they are
 * thrown, knock about, go dark and light up one by one, and the total lands. The dice are a 3D scene drawn
 * on the phone's graphics chip (engine.ts, through expo-gl; no web view); everything written on top of it
 * is ordinary app text, and the sounds and the buzz are the phone's own.
 *
 * It is built to open with nothing left to do (owner 2026-12-30). The scene is made and drawn once while
 * the stage is still out of sight (`ask` null), a piece each frame so the app never stalls; showing it
 * (`ask` set) only starts the dice turning and fades the stage in. If it is asked for before it is ready,
 * the dark stage and its title show at once and the dice fade in the moment they can be drawn.
 */
function DiceStage({ ask }: { ask: DiceAsk | null }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [phase, setPhase] = useState<'loading' | 'held' | 'rolling' | 'summed' | 'over' | 'failed'>('loading');
  const [tally, setTally] = useState<number[]>([]);
  const [result, setResult] = useState<{ kind: Kind; lives: number } | null>(null);
  // The stage's own size, once it has stopped changing: expo-gl never tells a scene that its view has grown.
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const settling = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dice = useRef<Dice | null>(null);
  const draw = useRef<((now: number) => void) | null>(null);
  const asked = useRef<DiceAsk | null>(ask);
  const running = useRef<boolean>(false);
  const gone = useRef<boolean>(false);
  const failed = useRef<boolean>(false);
  const lastBuzz = useRef<number>(0);
  const phaseNow = useRef<typeof phase>(phase);
  phaseNow.current = phase;

  // The stage fades in over the app; "Tap to roll" breathes; the result lands with a small bounce; the
  // total washes the screen for a moment; the dice fade in once they can be drawn.
  const seen = useSharedValue<number>(0);
  const breath = useSharedValue<number>(1);
  const landed = useSharedValue<number>(0);
  const wash = useSharedValue<number>(0);
  const shown3d = useSharedValue<number>(0);
  const stageStyle = useAnimatedStyle(() => ({ opacity: seen.value }));
  const promptStyle = useAnimatedStyle(() => ({ opacity: breath.value }));
  const resultStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, landed.value * 4), transform: [{ scale: 1.5 - 0.5 * landed.value }] }));
  const washStyle = useAnimatedStyle(() => ({ opacity: wash.value }));
  const sceneStyle = useAnimatedStyle(() => ({ opacity: shown3d.value }));

  // The dice turn only while the stage is in sight.
  const loop = (): void => {
    if (running.current || !draw.current) return;
    running.current = true;
    const next = (now: number): void => {
      if (gone.current || !asked.current || !draw.current) { running.current = false; return; }
      draw.current(now);
      requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  };
  // A roll begins: the dice back in the hand, told what to add up to, and in sight.
  const begin = (): void => {
    const now = asked.current, made = dice.current;
    if (!now || !made) return;
    made.ask(now.lives);
    made.hold(performance.now());
    setPhase('held');
    shown3d.value = withTiming(1, { duration: 220 });
    loop();
    void readySounds();
  };

  useEffect(() => {
    gone.current = false;
    if (!still) breath.value = withRepeat(withSequence(withTiming(0.45, { duration: 800 }), withTiming(1, { duration: 800 })), -1);
    return () => { gone.current = true; if (settling.current) clearTimeout(settling.current); restSounds(); };
    // Once, when the stage is made.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showing = ask?.id ?? null;
  useEffect(() => {
    asked.current = ask;
    if (!ask) { seen.value = withTiming(0, { duration: 160 }); return; }
    setTally([]); setResult(null); landed.value = 0; wash.value = 0;
    seen.value = withTiming(1, { duration: 180 });
    if (failed.current) setPhase('failed');
    else if (dice.current) begin();
    else { setPhase('loading'); shown3d.value = 0; }
    // The Android back button: nothing while the dice are still to be rolled or rolling, then the same as OK.
    if (Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { if (phaseNow.current === 'over' || phaseNow.current === 'failed') doneDice(); return true; });
    return () => back.remove();
    // A new showing, or its end.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showing]);

  const onLayout = (e: LayoutChangeEvent): void => {
    const { width, height } = e.nativeEvent.layout;
    if (settling.current) clearTimeout(settling.current);
    settling.current = setTimeout(() => { if (!gone.current && width > 0 && height > 0) setSize((was) => (was && was.width === width && was.height === height ? was : { width, height })); }, size ? 150 : 30);
  };
  // A phone's screen packs three pixels or more to a point. The dice are drawn at two and stretched: far
  // fewer pixels for the graphics chip to fill, and no softer to the eye.
  const shrink = Math.max(1, PixelRatio.get() / 2);

  const onContextCreate = async (gl: ExpoWebGLRenderingContext) => {
    try {
      const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
      // three.js asks its canvas only for a size and a place to hang listeners; a phone has no canvas, so it gets a stand-in.
      const canvas = (gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? ({ width, height, style: {}, addEventListener() {}, removeEventListener() {}, clientWidth: width, clientHeight: height } as unknown as HTMLCanvasElement);
      const renderer = new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGLRenderingContext, antialias: true });
      renderer.setPixelRatio(1);
      // Asking the chip whether each program built stops everything until it has; nobody reads the answer in a released app.
      renderer.debug.checkShaderErrors = __DEV__;
      const pictures = await loadPictures(gl, renderer);
      if (gone.current) return;
      const made = createDice(renderer, pictures, {
        width, height, lives: asked.current?.lives ?? null, still,
        events: {
          toss: (kind) => { diceSounds.toss(kind); setPhase('rolling'); },
          knock: (strength) => {
            diceSounds.knock(strength);
            const now = Date.now();
            if (strength > 0.3 && now - lastBuzz.current > 90) { lastBuzz.current = now; void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined); }
          },
          dark: () => diceSounds.down(),
          lit: (n, worths) => { diceSounds.tick(n); setTally(worths); void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined); },
          total: (kind, total) => {
            diceSounds.total(kind);
            setResult({ kind, lives: total }); setPhase('summed');
            landed.value = withTiming(1, { duration: kind === 'dud' || still ? 500 : 420, easing: kind === 'dud' || still ? Easing.out(Easing.quad) : Easing.out(Easing.back(2.4)) });
            if (kind !== 'dud' && !still) wash.value = withSequence(withTiming(kind === 'lucky' ? 0.85 : 0.2, { duration: 30 }), withTiming(0, { duration: kind === 'lucky' ? 800 : 380, easing: Easing.out(Easing.quad) }));
            void Haptics.notificationAsync(kind === 'dud' ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success).catch(() => undefined);
          },
          over: () => setPhase('over'),
        },
      });
      // Got ready a piece each frame, so nothing else in the app waits on it for long.
      for (const piece of made.warm) {
        piece();
        await new Promise<void>((done) => requestAnimationFrame(() => done()));
        if (gone.current) return;
      }
      let drawn = 0, began = 0;
      draw.current = (now: number): void => {
        // On the web the canvas follows the window; on a phone the view is made again when its size changes.
        if (gl.drawingBufferWidth !== renderer.domElement.width || gl.drawingBufferHeight !== renderer.domElement.height) made.resize(gl.drawingBufferWidth, gl.drawingBufferHeight);
        made.frame(now);
        gl.endFrameEXP();
        // A phone that can't keep up gets a lighter scene: after the first second, under 24 frames a second is too slow.
        if (++drawn === 30) began = now;
        if (drawn === 90 && now - began > 2500) made.lighten();
      };
      dice.current = made;
      // Asked for while it was being made: show it now. Otherwise it waits, drawn and ready, out of sight.
      if (asked.current) begin();
    } catch {
      // No 3D on this phone: the number is said plainly, so nobody is left without their lives.
      failed.current = true;
      if (!gone.current && asked.current) setPhase('failed');
    }
  };

  const tap = () => {
    if (phase === 'held') dice.current?.roll(performance.now());
  };
  const lives = ask?.lives ?? null;
  const shown = phase === 'failed' ? (lives === null ? null : { kind: 'sum' as Kind, lives }) : result;

  return (
    <Animated.View style={[styles.root, stageStyle, ask ? null : OUT_OF_REACH]} onLayout={onLayout} pointerEvents={ask ? 'auto' : 'none'} accessibilityViewIsModal={!!ask} accessibilityElementsHidden={!ask} importantForAccessibility={ask ? 'yes' : 'no-hide-descendants'}>
      {phase !== 'failed' && size && (
        <Animated.View pointerEvents="none" style={[styles.scene, { width: size.width / shrink, height: size.height / shrink, transform: [{ translateX: (size.width - size.width / shrink) / 2 }, { translateY: (size.height - size.height / shrink) / 2 }, { scale: shrink }] }, sceneStyle]}>
          <GLView key={size.width + 'x' + size.height} style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
        </Animated.View>
      )}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: GLOW[result?.kind ?? 'sum'] }, washStyle]} />
      <Pressable style={StyleSheet.absoluteFill} onPress={tap} disabled={phase !== 'held'} accessibilityRole="button" accessibilityLabel="The dice. Tap to roll." />

      <Text fixed style={[styles.kicker, { top: insets.top + 22 }]} numberOfLines={1}>{ask?.title ?? ''}</Text>

      <View pointerEvents="none" style={[styles.words, { bottom: insets.bottom + 110 }]}>
        {phase === 'held' && <Animated.View style={promptStyle}><Text fixed style={styles.prompt}>Tap to roll</Text></Animated.View>}
        {(phase === 'rolling' || phase === 'summed' || phase === 'over') && <Text fixed style={styles.tally}>{tally.join('  +  ')}</Text>}
        {phase === 'failed' && shown && <Text fixed style={[styles.result, { textShadowColor: GLOW.sum }]}>{shown.lives} Lives</Text>}
        {result && phase !== 'failed' && (
          <Animated.View style={[styles.landed, resultStyle]} accessible accessibilityLabel={`You have ${result.lives} lives.`}>
            <Text fixed style={[styles.result, result.kind === 'dud' ? styles.dud : null, { textShadowColor: GLOW[result.kind], textShadowRadius: result.kind === 'dud' ? 12 : 24 }]}>{result.lives} Lives</Text>
            {result.kind !== 'sum' && <Text fixed style={styles.note}>{result.kind === 'dud' ? 'Three skulls. A dud' : 'Three swords. Lucky roll'}</Text>}
          </Animated.View>
        )}
      </View>

      {(phase === 'over' || phase === 'failed') && (
        <View style={[styles.foot, { bottom: insets.bottom + 44 }]}>
          <StageButtons actions={[{ label: 'OK', onPress: doneDice }]} />
        </View>
      )}

      <View pointerEvents="none" style={[styles.key, { bottom: insets.bottom + 14 }]}>
        <View style={styles.keyPart}><Skull size={14} color={FAINT} /><Text fixed style={styles.keyText}>Skull counts as 3</Text></View>
        <View style={styles.keyPart}><Swords size={14} color={FAINT} /><Text fixed style={styles.keyText}>Swords count as 4</Text></View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Over everything in the app, sheets included.
  root: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: NIGHT, zIndex: 100, elevation: 100 },
  scene: { position: 'absolute', left: 0, top: 0 },
  kicker: { position: 'absolute', left: space.edge, right: space.edge, fontFamily: fonts.display, fontSize: 24, lineHeight: 26, letterSpacing: 1.5, color: GREY, textAlign: 'center' },
  words: { position: 'absolute', left: space.edge, right: space.edge, alignItems: 'center', gap: 10 },
  prompt: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: 4, color: PALE, textAlign: 'center', marginBottom: 50 },
  tally: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: 2, color: '#D1D5DB', textAlign: 'center', minHeight: 36 },
  landed: { alignItems: 'center', gap: 8 },
  // The padding is room for the glow: Android cuts a text's shadow off at the text's own box.
  result: { fontFamily: fonts.display, fontSize: 80, lineHeight: 80, letterSpacing: 3, color: PALE, textAlign: 'center', textTransform: 'uppercase', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 24, paddingHorizontal: 36, paddingVertical: 20, marginVertical: -20 },
  dud: { color: '#D1D5DB' },
  note: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, letterSpacing: 2, color: GREY, textAlign: 'center', textTransform: 'uppercase' },
  foot: { position: 'absolute', left: space.edge, right: space.edge },
  key: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 18 },
  keyPart: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  keyText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 16, color: FAINT },
});
