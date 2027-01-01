import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import * as Haptics from 'expo-haptics';
import { Info, Skull, Swords } from 'lucide-react-native';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { BackHandler, PixelRatio, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as THREE from 'three';

import { StageButtons } from '@/src/core/cards/CardViewer';
import { createDice, type DayLook, type Dice, type DiceEvents, type Kind, type ModelPictures } from '@/src/core/dice/engine';
import { diceHost, doneDice, failDice, lastDiceTable, readyDice, type DiceAsk, type DiceTable, type TableRoll } from '@/src/core/dice/host';
import type { FaceArt } from '@/src/core/dice/marks';
import { loadModelPictures, loadPictures } from '@/src/core/dice/pictures';
import { diceSounds, readySounds, restSounds } from '@/src/core/dice/sounds';
import { createTrayDice, markColour, TRAY_LIFT, type TrayDice } from '@/src/core/dice/tray';
import { colors, fonts, radius, roleLine, space, themeName } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

// A roll's own stage (Lucky Lives) is always dark, whatever the app's theme: the same night the cards are shown on.
const NIGHT = '#05070D', PALE = '#F9FAFB', GREY = '#9CA3AF';
// A page's table is the page (owner 2026-12-31: "in light mode the Play tab remains dark"): in the light theme
// it is drawn by day, in the page's own colours; in the dark theme it is the night.
const DAY: DayLook | null = themeName === 'light' ? { page: colors.bg, ink: colors.text, line: roleLine } : null;
const PAGE = DAY ? DAY.page : NIGHT;
// What a try-out of the Blender die carries when no page has laid a table yet.
const TRY_DICE: [FaceArt[], FaceArt[], FaceArt[]] = [[{ word: 'Arena' }], [{ word: 'Dice' }], [{ icon: 'swords', colour: '#cfe0ff' }]];
// The dice in their tray (tray.ts) stand on the app's own page, the dark die in the dark theme and the ivory one in
// the light; the words round them are the page's. How much of the screen the words keep, top and foot, in points.
const TRAY_NIGHT = themeName !== 'light', TRAY_TOP = 64, TRAY_FOOT = 250;
const GLOW: Record<Kind, string> = { sum: '#1e9bff', dud: '#ff4a3d', lucky: '#cfe0ff' };
// While the stage waits out of sight it must not take a tap meant for the app under it. A phone is told so
// with pointerEvents; a browser's canvas takes clicks regardless, so there the stage is also made hidden.
// Says how long the dice took to get ready, in the device's log. For measuring a build; off in what ships.
const DICE_TIMES = false;
const OUT_OF_REACH = Platform.OS === 'web' ? ({ visibility: 'hidden' } as object) : null;

/**
 * The app itself, around everything but the dice. While a Lucky Lives roll is up over it, it takes no taps:
 * on Android the roll is lifted over the app by elevation alone (see `over` below), which is how it is drawn
 * but not how taps are handed out, so the app under it has to step aside for them to reach the roll.
 */
export function UnderDice({ children }: { children: ReactNode }) {
  const { ask } = useSyncExternalStore(diceHost.subscribe, diceHost.get, diceHost.get);
  return <View style={styles.app} pointerEvents={ask ? 'none' : 'auto'} collapsable={false}>{children}</View>;
}

/**
 * Where the dice live: once, over the whole app (the root layout holds this). Nothing is here until the
 * dice are wanted or being got ready (host.ts); then the stage is mounted, out of sight until it is shown.
 *
 * It is shown in one of two ways. For a Lucky Lives roll (`ask`) it comes up over everything, with its own
 * words and button. For a page's table (`table`, the Play tab) it lies under the whole app instead, drawn
 * through the page, which is see-through and says its own words: the same dice, the same scene, one set.
 */
export function DiceHost() {
  const { ask, warm, table, roll } = useSyncExternalStore(diceHost.subscribe, diceHost.get, diceHost.get);
  return ask || warm || table ? <DiceStage ask={ask} table={table} roll={roll} /> : null;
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
function DiceStage({ ask, table, roll }: { ask: DiceAsk | null; table: DiceTable | null; roll: TableRoll | null }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [phase, setPhase] = useState<'loading' | 'held' | 'rolling' | 'summed' | 'over' | 'failed'>('loading');
  const [tally, setTally] = useState<{ worth: number; colour?: string }[]>([]);
  const [result, setResult] = useState<{ kind: Kind; lives: number } | null>(null);
  // What the skull and the swords are worth, behind a button at the top (owner 2026-12-30: nothing but the
  // dice and their words on the stage itself).
  const [info, setInfo] = useState<boolean>(false);
  // The stage's own size, once it has stopped changing: expo-gl never tells a scene that its view has grown.
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const settling = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dice = useRef<Dice | null>(null);
  // The dice in their tray: a scene of their own, drawn in the same view, made the first time they are asked for.
  const trayDice = useRef<TrayDice | null>(null);
  // What the scene is drawn with, for pictures fetched later (the Blender die's, only when it is tried).
  const gear = useRef<{ gl: ExpoWebGLRenderingContext; renderer: THREE.WebGLRenderer } | null>(null);
  const modelPictures = useRef<ModelPictures | null>(null);
  const draw = useRef<((now: number) => void) | null>(null);
  const asked = useRef<DiceAsk | null>(ask);
  // The page's table and its roll, as they are now (a Lucky Lives showing goes over them).
  const tabled = useRef<DiceTable | null>(table);
  tabled.current = table;
  const rolled = useRef<TableRoll | null>(roll);
  rolled.current = roll;
  const thrown = useRef<number | null>(null);
  // The size the tray's scene was last told.
  const trayed = useRef<string>('');
  const under = !ask && !!table;
  const points = useRef<number>(0);
  const running = useRef<boolean>(false);
  const gone = useRef<boolean>(false);
  const failed = useRef<boolean>(false);
  // Which graphics view is the one in use: a view replaced while it was still being set up (the screen's size
  // settling as the app opens) must not go on working, nor have its dying taken for a phone that can't draw.
  const views = useRef<number>(0);
  const lastBuzz = useRef<number>(0);
  const heard = useRef<DiceEvents | null>(null);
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
      if (gone.current || (!asked.current && !tabled.current) || !draw.current) { running.current = false; return; }
      draw.current(now);
      requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  };
  // A roll begins: the dice back in the hand, told what to add up to, and in sight.
  const begin = (gather = false): void => {
    const now = asked.current, made = dice.current;
    if (!now || !made) return;
    if (now.tray) { void beginTray(now, gather); return; }
    if (now.model && !modelPictures.current) {
      // The Blender die's pictures are fetched the first time it is tried; then this begins again.
      const with3d = gear.current;
      if (with3d) void loadModelPictures(with3d.gl, with3d.renderer).then((got) => { modelPictures.current = got; if (!gone.current && asked.current === now) begin(); }, () => { if (!gone.current && asked.current === now) setPhase('failed'); });
      return;
    }
    made.model(now.model ? modelPictures.current : null);
    made.look(false);
    made.table(now.model ? (lastDiceTable()?.dice ?? TRY_DICE) : null);
    made.ask(now.lives);
    made.hold(performance.now());
    setPhase('held');
    shown3d.value = withTiming(1, { duration: 220 });
    loop();
    void readySounds();
  };
  // The same with the dice in their tray. The first time, the scene is made, a piece each frame (as on opening).
  const beginTray = async (now: DiceAsk, gather: boolean): Promise<void> => {
    const with3d = gear.current;
    if (!with3d) return;
    try {
      if (!trayDice.current) {
        shown3d.value = 0;
        const { gl, renderer } = with3d, { top, foot } = room(gl);
        const made = createTrayDice(renderer, { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, top, foot, still, night: TRAY_NIGHT, events: heard.current! });
        for (const piece of made.warm) { piece(); await new Promise<void>((done) => requestAnimationFrame(() => done())); if (gone.current || gear.current !== with3d) return; }
        trayDice.current = made;
      }
    } catch (e) {
      if (__DEV__) console.warn('[dice] the tray could not be drawn: ' + String(e));
      if (!gone.current && asked.current === now) setPhase('failed');
      return;
    }
    if (asked.current !== now) return;
    trayDice.current.ask(now.lives);
    trayDice.current.hold(performance.now(), gather);
    shown3d.value = withTiming(1, { duration: 220 });
    loop();
    void readySounds();
    // Lifted from the tray, they can be dropped again once they hang.
    if (gather && !still) { setPhase('loading'); await new Promise<void>((done) => setTimeout(done, TRAY_LIFT)); }
    if (!gone.current && asked.current === now) setPhase('held');
  };
  /** How much of the picture's top and foot the words take, in its own pixels. */
  const room = (gl: ExpoWebGLRenderingContext): { top: number; foot: number } => {
    const each = points.current ? gl.drawingBufferWidth / points.current : 1;
    return { top: (insets.top + TRAY_TOP) * each, foot: (insets.bottom + TRAY_FOOT) * each };
  };
  // The page's table: the dice dressed for it, in the hand, in sight; and thrown, if the page has already asked.
  const lay = (): void => {
    const now = tabled.current, made = dice.current;
    if (!now || !made || asked.current) return;
    made.model(null);
    made.look(true);
    made.table(now.dice);
    made.hold(performance.now());
    thrown.current = null;
    shown3d.value = withTiming(1, { duration: 220 });
    loop();
    void readySounds();
    cast();
  };
  const cast = (): void => {
    const now = rolled.current, made = dice.current;
    if (!made || asked.current || !tabled.current) return;
    if (now && thrown.current !== now.id) { thrown.current = now.id; made.rollTable(now.shows, performance.now()); }
    else if (!now && thrown.current !== null) { thrown.current = null; made.hold(performance.now(), true); }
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
    if (!ask) {
      // The showing is over: out of sight, or back to the page's table if it has one.
      seen.value = withTiming(tabled.current ? 1 : 0, { duration: 160 });
      lay();
      return;
    }
    setTally([]); setResult(null); setInfo(false); landed.value = 0; wash.value = 0;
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

  // The page's table comes, changes or goes.
  useEffect(() => {
    if (asked.current) return;
    seen.value = withTiming(table ? 1 : 0, { duration: 180 });
    if (failed.current) { if (table) failDice(); return; }
    lay();
    // seen and lay are the same from one drawing to the next.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table]);
  // The page throws the dice, or gathers them.
  const rolling = roll?.id ?? null;
  useEffect(() => {
    cast();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolling]);

  const onLayout = (e: LayoutChangeEvent): void => {
    const { width, height } = e.nativeEvent.layout;
    if (settling.current) clearTimeout(settling.current);
    // The first size waits a little longer: as the app opens the screen's size is given twice in a row, and a
    // view made for the first would be thrown away half built.
    settling.current = setTimeout(() => { if (!gone.current && width > 0 && height > 0) setSize((was) => (was && was.width === width && was.height === height ? was : { width, height })); }, size ? 150 : 300);
  };
  // A phone's screen packs three pixels or more to a point. The dice are drawn at two and stretched: far
  // fewer pixels for the graphics chip to fill, and no softer to the eye.
  const shrink = Math.max(1, PixelRatio.get() / 2);

  const onContextCreate = async (gl: ExpoWebGLRenderingContext) => {
    const mine = ++views.current, stale = (): boolean => gone.current || mine !== views.current;
    try {
      const t0 = performance.now(), took: string[] = [], lap = (what: string): void => { took.push(what + ' ' + Math.round(performance.now() - t0)); };
      const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
      // three.js asks its canvas only for a size and a place to hang listeners; a phone has no canvas, so it gets a stand-in.
      const canvas = (gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? ({ width, height, style: {}, addEventListener() {}, removeEventListener() {}, clientWidth: width, clientHeight: height } as unknown as HTMLCanvasElement);
      const renderer = new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGLRenderingContext, antialias: true });
      renderer.setPixelRatio(1);
      // Asking the chip whether each program built stops everything until it has; nobody reads the answer in a released app.
      renderer.debug.checkShaderErrors = __DEV__;
      const pictures = await loadPictures(gl, renderer);
      lap('pictures');
      if (stale()) return;
      trayDice.current = null;
      heard.current = {
        thrown: (order) => rolled.current?.onThrown?.(order),
        toss: (kind) => { diceSounds.toss(kind, !!asked.current?.tray); if (asked.current) setPhase('rolling'); },
        knock: (strength) => {
          diceSounds.knock(strength);
          const now = Date.now();
          if (strength > 0.3 && now - lastBuzz.current > 90) { lastBuzz.current = now; void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined); }
        },
        dark: () => diceSounds.down(),
        lit: (n, worths, marks) => { diceSounds.tick(n); if (asked.current) setTally(worths.map((worth, k) => ({ worth, colour: marks?.[k] && markColour(marks[k], TRAY_NIGHT) }))); void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined); },
        total: (kind, total) => {
          diceSounds.total(kind);
          // A table's roll: the page says what landed.
          if (!asked.current) { rolled.current?.onLanded(); void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined); return; }
          // A try-out of the Blender die: there is nothing to add up.
          if (asked.current.model) { setPhase('summed'); void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined); return; }
          setResult({ kind, lives: total }); setPhase('summed');
          landed.value = withTiming(1, { duration: kind === 'dud' || still ? 500 : 420, easing: kind === 'dud' || still ? Easing.out(Easing.quad) : Easing.out(Easing.back(2.4)) });
          if (kind !== 'dud' && !still) wash.value = withSequence(withTiming(kind === 'lucky' ? 0.85 : 0.2, { duration: 30 }), withTiming(0, { duration: kind === 'lucky' ? 800 : 380, easing: Easing.out(Easing.quad) }));
          void Haptics.notificationAsync(kind === 'dud' ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        },
        over: () => { if (asked.current) setPhase('over'); else rolled.current?.onOver?.(); },
      };
      const made = createDice(renderer, pictures, { width, height, lives: asked.current?.lives ?? null, still, day: DAY, events: heard.current });
      lap('built');
      // Got ready a piece each frame, so nothing else in the app waits on it for long.
      for (const piece of made.warm) {
        piece();
        await new Promise<void>((done) => requestAnimationFrame(() => done()));
        if (stale()) return;
      }
      draw.current = (now: number): void => {
        if (asked.current?.tray) {
          if (!trayDice.current) return;
          const { top, foot } = room(gl), sized = gl.drawingBufferWidth + 'x' + gl.drawingBufferHeight + ' ' + top + ' ' + foot;
          if (trayed.current !== sized) { trayed.current = sized; trayDice.current.resize(gl.drawingBufferWidth, gl.drawingBufferHeight, top, foot); }
          trayDice.current.frame(now);
          gl.endFrameEXP();
          return;
        }
        trayed.current = '';
        // On the web the canvas follows the window; on a phone the view is made again when its size changes.
        if (gl.drawingBufferWidth !== renderer.domElement.width || gl.drawingBufferHeight !== renderer.domElement.height) made.resize(gl.drawingBufferWidth, gl.drawingBufferHeight);
        // A page's table sits in the page's middle, which a side panel moves off the screen's; a Lucky Lives roll has the whole screen.
        made.shift(asked.current || !tabled.current || !points.current ? 0 : Math.round(((tabled.current.shiftX ?? 0) * gl.drawingBufferWidth) / points.current));
        made.frame(now);
        gl.endFrameEXP();
      };
      dice.current = made;
      gear.current = { gl, renderer };
      modelPictures.current = null;
      lap('warm');
      if (__DEV__ || DICE_TIMES) console.log('[dice] ready at ' + Math.round(performance.now()) + ' ms of the app; from the context: ' + took.join(', ') + '; ' + width + 'x' + height);
      readyDice();
      // Asked for while it was being made: show it now. Otherwise it waits, drawn and ready, out of sight.
      if (asked.current) begin(); else lay();
    } catch (e) {
      if (stale()) return;
      if (__DEV__) console.warn('[dice] could not be drawn: ' + String(e));
      // No 3D on this phone: the number is said plainly, so nobody is left without their lives.
      failed.current = true;
      if (!gone.current && asked.current) setPhase('failed');
      if (!gone.current && tabled.current) failDice();
    }
  };

  const tap = () => {
    setInfo(false);
    if (phase !== 'held') return;
    if (ask?.tray) trayDice.current?.roll(performance.now());
    else if (ask?.model) {
      // A try-out: each die lands on any of what it carries.
      const carried = lastDiceTable()?.dice ?? TRY_DICE, any = (faces: FaceArt[]): FaceArt => faces[Math.floor(Math.random() * faces.length)] ?? TRY_DICE[2][0]!;
      dice.current?.rollTable([any(carried[0]), any(carried[1]), any(carried[2])], performance.now());
    } else dice.current?.roll(performance.now());
  };
  // A try-out is thrown as often as wanted.
  const again = () => {
    if (ask?.tray) { setTally([]); setResult(null); landed.value = 0; }
    begin(true);
  };
  points.current = size?.width ?? 0;
  const lives = ask?.lives ?? null, onTray = !!ask?.tray, tried = !!ask?.model || (onTray && lives === null);
  const shown = phase === 'failed' ? (lives === null ? null : { kind: 'sum' as Kind, lives }) : result;

  return (
    <Animated.View style={[styles.root, { backgroundColor: onTray ? colors.bg : ask ? NIGHT : PAGE }, ask ? styles.over : null, stageStyle, ask || table ? null : OUT_OF_REACH]} onLayout={onLayout} pointerEvents={ask ? 'auto' : 'none'} accessibilityViewIsModal={!!ask} accessibilityElementsHidden={!ask} importantForAccessibility={ask ? 'yes' : 'no-hide-descendants'}>
      {phase !== 'failed' && size && (
        <Animated.View pointerEvents="none" style={[styles.scene, { width: size.width / shrink, height: size.height / shrink, transform: [{ translateX: (size.width - size.width / shrink) / 2 }, { translateY: (size.height - size.height / shrink) / 2 }, { scale: shrink }] }, sceneStyle]}>
          <GLView key={size.width + 'x' + size.height} style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
        </Animated.View>
      )}
      {!under && (
      <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: onTray ? 'transparent' : GLOW[result?.kind ?? 'sum'] }, washStyle]} />
      <Pressable style={StyleSheet.absoluteFill} onPress={tap} disabled={phase !== 'held'} accessibilityRole="button" accessibilityLabel="The dice. Tap to roll." />

      <Text fixed style={[styles.kicker, { top: insets.top + 22 }, onTray && styles.trayMuted]} numberOfLines={1}>{ask?.title ?? ''}</Text>
      {!ask?.model && (
      <View style={[styles.top, { top: insets.top + 12 }]}>
        <IconButton icon={Info} label={info ? 'Hide what the marks are worth' : 'What the marks are worth'} onPress={() => setInfo((v) => !v)} color={onTray ? (info ? colors.text : colors.textMuted) : info ? PALE : GREY} />
        {info && (
          <Pressable onPress={() => setInfo(false)} accessibilityRole="text" style={[styles.info, onTray && styles.trayInfo]}>
            <View style={styles.infoRow}><Skull size={18} color={GREY} /><Text fixed style={[styles.infoText, onTray && styles.trayText]}>Counts as 3. Three skulls: 7 lives</Text></View>
            <View style={styles.infoRow}><Swords size={18} color={GREY} /><Text fixed style={[styles.infoText, onTray && styles.trayText]}>Count as 4. Three swords: 14 lives</Text></View>
          </Pressable>
        )}
      </View>
      )}

      <View pointerEvents="none" style={[styles.words, { bottom: insets.bottom + 92 }]}>
        {phase === 'held' && <Animated.View style={promptStyle}><Text fixed style={[styles.prompt, onTray && styles.trayText]}>{onTray ? 'Tap to drop' : 'Tap to roll'}</Text></Animated.View>}
        {(phase === 'rolling' || phase === 'summed' || phase === 'over') && <Text fixed style={[styles.tally, onTray && styles.trayMuted]}>{tally.map((t, n) => <Text key={n} fixed style={[styles.tally, onTray && styles.trayMuted]}>{n ? '  +  ' : ''}<Text fixed style={[styles.tally, t.colour ? { color: t.colour } : null]}>{t.worth}</Text></Text>)}</Text>}
        {phase === 'failed' && shown && <Text fixed style={[styles.result, { textShadowColor: GLOW.sum }]}>{shown.lives} Lives</Text>}
        {result && phase !== 'failed' && (
          <Animated.View style={[styles.landed, resultStyle]} accessible accessibilityLabel={`You have ${result.lives} lives.`}>
            <Text fixed style={[styles.result, result.kind === 'dud' ? styles.dud : null, onTray ? [styles.trayResult, result.kind !== 'sum' && { color: markColour(result.kind === 'dud' ? 'skull' : 'swords', TRAY_NIGHT) }] : { textShadowColor: GLOW[result.kind], textShadowRadius: result.kind === 'dud' ? 12 : 24 }]}>{result.lives} Lives</Text>
            {result.kind !== 'sum' && <Text fixed style={[styles.note, onTray && styles.trayMuted]}>{result.kind === 'dud' ? 'Three skulls. A dud' : 'Three swords. Lucky roll'}</Text>}
          </Animated.View>
        )}
      </View>

      {(phase === 'over' || phase === 'failed') && (
        <View style={[styles.foot, { bottom: insets.bottom + 24 }]}>
          <StageButtons page={onTray} actions={tried && phase === 'over' ? [{ label: 'OK', onPress: doneDice }, { label: 'Roll again', quiet: true, onPress: again }] : [{ label: 'OK', onPress: doneDice }]} />
        </View>
      )}
      </>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  // The app's first view, so by itself it lies under everything: a page's table, seen through the page.
  root: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  // For a Lucky Lives roll: over everything in the app, sheets included. On Android that is by elevation alone:
  // a change of zIndex has the view taken out and put back, which throws its drawing surface away, and the
  // whole scene would be built again every time the dice changed places.
  over: Platform.OS === 'android' ? { elevation: 100 } : { zIndex: 100 },
  scene: { position: 'absolute', left: 0, top: 0 },
  // Clear of the info button on the right, and as far in on the left so it stays centred.
  kicker: { position: 'absolute', left: 60, right: 60, fontFamily: fonts.display, fontSize: 24, lineHeight: 26, letterSpacing: 1.5, color: GREY, textAlign: 'center' },
  words: { position: 'absolute', left: space.edge, right: space.edge, alignItems: 'center', gap: 10 },
  prompt: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: 4, color: PALE, textAlign: 'center', marginBottom: 50 },
  tally: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: 2, color: '#D1D5DB', textAlign: 'center', minHeight: 36 },
  landed: { alignItems: 'center', gap: 8 },
  // The padding is room for the glow: Android cuts a text's shadow off at the text's own box.
  result: { fontFamily: fonts.display, fontSize: 80, lineHeight: 80, letterSpacing: 3, color: PALE, textAlign: 'center', textTransform: 'uppercase', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 24, paddingHorizontal: 36, paddingVertical: 20, marginVertical: -20 },
  dud: { color: '#D1D5DB' },
  note: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, letterSpacing: 2, color: GREY, textAlign: 'center', textTransform: 'uppercase' },
  foot: { position: 'absolute', left: space.edge, right: space.edge },
  top: { position: 'absolute', right: space.md, alignItems: 'flex-end', gap: space.xs },
  info: { padding: space.md, gap: space.sm, borderRadius: radius.surface, backgroundColor: '#111827', borderWidth: 1, borderColor: '#1F2937' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  // The dice in their tray: the page's own colours in either theme, and no glow.
  trayText: { color: colors.text },
  trayMuted: { color: colors.textMuted },
  trayResult: { color: colors.text, textShadowColor: 'transparent' },
  trayInfo: { backgroundColor: colors.surface, borderColor: colors.border },
  infoText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: '#E5E7EB' },
});
