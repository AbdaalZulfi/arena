import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import * as Haptics from 'expo-haptics';
import { Skull, Swords } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as THREE from 'three';

import { StageButtons } from '@/src/core/cards/CardViewer';
import { createDice, type Dice, type Kind } from '@/src/core/dice/engine';
import { loadPictures } from '@/src/core/dice/pictures';
import { loadSounds, type DiceSounds } from '@/src/core/dice/sounds';
import { fonts, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

// The stage is always dark, whatever the app's theme: the same night the cards are shown on.
const NIGHT = '#05070D', PALE = '#F9FAFB', GREY = '#9CA3AF', FAINT = '#6B7280';
const GLOW: Record<Kind, string> = { sum: '#1e9bff', dud: '#ff4a3d', lucky: '#cfe0ff' };

/**
 * The Lucky Lives dice roll, full screen (PLAN.md 3.9): three dice hang over a table; tap and they are
 * thrown, knock about, go dark and light up one by one, and the total lands. The dice are a 3D scene drawn
 * on the phone's graphics chip (engine.ts, through expo-gl; no web view); everything written on top of it
 * is ordinary app text, and the sounds and the buzz are the phone's own.
 *
 * lives: what the dice are to add up to (the server has already dealt them); null rolls three fair dice.
 */
export function DiceStage({ title, lives, onDone }: { title: string; lives: number | null; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [phase, setPhase] = useState<'loading' | 'held' | 'rolling' | 'summed' | 'over' | 'failed'>('loading');
  const [tally, setTally] = useState<number[]>([]);
  const [result, setResult] = useState<{ kind: Kind; lives: number } | null>(null);
  const dice = useRef<Dice | null>(null);
  const sounds = useRef<DiceSounds | null>(null);
  const gone = useRef<boolean>(false);
  const lastBuzz = useRef<number>(0);

  // "Tap to roll" breathes; the result lands with a small bounce; the total washes the screen for a moment.
  const breath = useSharedValue<number>(1);
  const landed = useSharedValue<number>(0);
  const wash = useSharedValue<number>(0);
  useEffect(() => {
    if (!still) breath.value = withRepeat(withSequence(withTiming(0.45, { duration: 800 }), withTiming(1, { duration: 800 })), -1);
    try { sounds.current = loadSounds(); } catch { sounds.current = null; }
    return () => { gone.current = true; sounds.current?.release(); };
    // Once, when the stage opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const promptStyle = useAnimatedStyle(() => ({ opacity: breath.value }));
  const resultStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, landed.value * 4), transform: [{ scale: 1.5 - 0.5 * landed.value }] }));
  const washStyle = useAnimatedStyle(() => ({ opacity: wash.value }));

  const onContextCreate = async (gl: ExpoWebGLRenderingContext) => {
    try {
      const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
      // three.js asks its canvas only for a size and a place to hang listeners; a phone has no canvas, so it gets a stand-in.
      const canvas = (gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? ({ width, height, style: {}, addEventListener() {}, removeEventListener() {}, clientWidth: width, clientHeight: height } as unknown as HTMLCanvasElement);
      const renderer = new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGLRenderingContext, antialias: true });
      renderer.setPixelRatio(1);
      const pictures = await loadPictures(gl, renderer);
      if (gone.current) return;
      const made = createDice(renderer, pictures, {
        width, height, lives, still,
        events: {
          toss: () => { sounds.current?.toss(); setPhase('rolling'); },
          knock: (strength) => {
            sounds.current?.knock(strength);
            const now = Date.now();
            if (strength > 0.3 && now - lastBuzz.current > 90) { lastBuzz.current = now; void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined); }
          },
          dark: () => sounds.current?.down(),
          lit: (n, worths) => { sounds.current?.tick(n); setTally(worths); void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined); },
          total: (kind, total) => {
            sounds.current?.total(kind);
            setResult({ kind, lives: total }); setPhase('summed');
            landed.value = withTiming(1, { duration: kind === 'dud' || still ? 500 : 420, easing: kind === 'dud' || still ? Easing.out(Easing.quad) : Easing.out(Easing.back(2.4)) });
            if (kind !== 'dud' && !still) wash.value = withSequence(withTiming(kind === 'lucky' ? 0.85 : 0.2, { duration: 30 }), withTiming(0, { duration: kind === 'lucky' ? 800 : 380, easing: Easing.out(Easing.quad) }));
            void Haptics.notificationAsync(kind === 'dud' ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success).catch(() => undefined);
          },
          over: () => setPhase('over'),
        },
      });
      dice.current = made;
      setPhase('held');
      let drawn = 0, began = 0;
      const frame = (now: number) => {
        if (gone.current) return;
        // A phone's screen can turn or resize under the stage.
        if (gl.drawingBufferWidth !== renderer.domElement.width || gl.drawingBufferHeight !== renderer.domElement.height) made.resize(gl.drawingBufferWidth, gl.drawingBufferHeight);
        made.frame(now);
        gl.endFrameEXP();
        // A phone that can't keep up gets a lighter scene: after the first second, under 24 frames a second is too slow.
        if (++drawn === 30) began = now;
        if (drawn === 90 && now - began > 2500) made.lighten();
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    } catch {
      // No 3D on this phone: the number is said plainly, so nobody is left without their lives.
      if (!gone.current) setPhase('failed');
    }
  };

  const tap = () => {
    if (phase === 'held') dice.current?.roll(performance.now());
  };
  const shown = phase === 'failed' ? (lives === null ? null : { kind: 'sum' as Kind, lives }) : result;

  return (
    <View style={styles.root}>
      {phase !== 'failed' && <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: GLOW[result?.kind ?? 'sum'] }, washStyle]} />
      <Pressable style={StyleSheet.absoluteFill} onPress={tap} disabled={phase !== 'held'} accessibilityRole="button" accessibilityLabel="The dice. Tap to roll." />

      <Text fixed style={[styles.kicker, { top: insets.top + 22 }]} numberOfLines={1}>{title}</Text>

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
          <StageButtons actions={[{ label: 'OK', onPress: onDone }]} />
        </View>
      )}

      <View pointerEvents="none" style={[styles.key, { bottom: insets.bottom + 14 }]}>
        <View style={styles.keyPart}><Skull size={14} color={FAINT} /><Text fixed style={styles.keyText}>Skull counts as 3</Text></View>
        <View style={styles.keyPart}><Swords size={14} color={FAINT} /><Text fixed style={styles.keyText}>Swords count as 4</Text></View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: NIGHT },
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
