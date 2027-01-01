import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import * as Haptics from 'expo-haptics';
import { Info, Skull, Swords } from 'lucide-react-native';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { BackHandler, PixelRatio, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as THREE from 'three';

import { StageButtons } from '@/src/core/cards/CardViewer';
import { diceHost, doneDice, failDice, readyDice, type DiceAsk, type DiceTable, type TableRoll } from '@/src/core/dice/host';
import { LIVES_DUD, LIVES_LUCKY, LIVES_START, type LivesKind } from '@/src/core/dice/lives';
import { countColour, createTrayDice, TRAY_LIFT, type DiceEvents, type TrayDice } from '@/src/core/dice/tray';
import { trayTrack } from '@/src/core/dice/trayTrack';
import { fonts, palettes, radius, space, themeName } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

// The dice stand on the page's own colour, the dark die in the dark theme and the ivory one in the light; the words
// round them are the page's. How much of the screen the words keep, top and foot, in points: for a Lucky Lives
// roll, and on a page's table (its header, and the role, the pair and the buttons).
const LIVES_ROOM = { top: 64, foot: 250 }, TABLE_ROOM = { top: 64, foot: 232 };
type Look = 'dark' | 'light';
/** How long a tap waits for its lives. */
const DRAW_MS = 10_000;
// A phone's drawing surface does not smooth edges, so there the scene does it itself; a browser does.
const FINE = Platform.OS !== 'web' || (__DEV__ && (globalThis as { __fine?: boolean }).__fine === true);
/** The theme a roll is shown in: the app's own, or the one a try-out asks for. */
const lookOf = (ask: DiceAsk): Look => ask.trial?.look ?? themeName;
/** What three skulls or three swords take or add (LIVES_EXTRA), said under the total. */
const THREE_ALIKE: Record<Exclude<LivesKind, 'sum'>, string> = { dud: 'Three skulls: \u22121 more', lucky: 'Three swords: +1 bonus' };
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
 * The Lucky Lives dice roll, full screen (PLAN.md 3.9): three dice hang in the air; tap and they
 * drop into their tray, and their marks fill with colour one by one as the lives are added up. The dice are a 3D
 * scene drawn on the phone's graphics chip (tray.ts, through expo-gl; no web view); everything written on top of it
 * is ordinary app text, and the sounds and the buzz are the phone's own.
 *
 * It is built to open with nothing left to do (owner 2026-12-30). The scene is made and drawn once while
 * the stage is still out of sight (`ask` null), a piece each frame so the app never stalls; showing it
 * (`ask` set) only starts the dice turning and fades the stage in. If it is asked for before it is ready,
 * the stage and its title show at once and the dice fade in the moment they can be drawn.
 */
function DiceStage({ ask, table, roll }: { ask: DiceAsk | null; table: DiceTable | null; roll: TableRoll | null }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [phase, setPhase] = useState<'loading' | 'held' | 'asking' | 'rolling' | 'summed' | 'over' | 'failed'>('loading');
  const [tally, setTally] = useState<number[]>([]);
  const [result, setResult] = useState<{ kind: LivesKind; lives: number } | null>(null);
  // What the skull and the swords are worth, behind a button at the top (owner 2026-12-30: nothing but the
  // dice and their words on the stage itself).
  const [info, setInfo] = useState<boolean>(false);
  // The lives as the server drew them on the tap, and whether it could not be reached.
  const [drawn, setDrawn] = useState<number | null>(null);
  const [missed, setMissed] = useState<boolean>(false);
  // The stage's own size, once it has stopped changing: expo-gl never tells a scene that its view has grown.
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const settling = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The dice in their tray: a scene for each theme, drawn in the same view. The app's own is made ahead; the other only when a try-out asks for it.
  const scenes = useRef<Partial<Record<Look, TrayDice>>>({});
  // What the scenes are drawn with.
  const gear = useRef<{ gl: ExpoWebGLRenderingContext; renderer: THREE.WebGLRenderer } | null>(null);
  const draw = useRef<((now: number) => void) | null>(null);
  const asked = useRef<DiceAsk | null>(ask);
  // The page's table and its roll, as they are now (a Lucky Lives showing goes over them).
  const tabled = useRef<DiceTable | null>(table);
  tabled.current = table;
  const rolled = useRef<TableRoll | null>(roll);
  rolled.current = roll;
  const thrown = useRef<number | null>(null);
  // The size the scene was last told.
  const sized = useRef<string>('');
  const under = !ask && !!table;
  const points = useRef<number>(0);
  const running = useRef<boolean>(false);
  const gone = useRef<boolean>(false);
  const failed = useRef<boolean>(false);
  // Which graphics view is the one in use: a view replaced while it was still being set up (the screen's size
  // settling as the app opens) must not go on working, nor have its dying taken for a phone that can't draw.
  const views = useRef<number>(0);
  const lastBuzz = useRef<number>(0);
  const phaseNow = useRef<typeof phase>(phase);
  phaseNow.current = phase;
  const missedNow = useRef<boolean>(false);

  // The stage fades in over the app; "Tap to roll" breathes; the result lands with a small bounce; the
  // dice fade in once they can be drawn.
  const seen = useSharedValue<number>(0);
  const breath = useSharedValue<number>(1);
  const landed = useSharedValue<number>(0);
  const shown3d = useSharedValue<number>(0);
  const stageStyle = useAnimatedStyle(() => ({ opacity: seen.value }));
  const promptStyle = useAnimatedStyle(() => ({ opacity: breath.value }));
  const resultStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, landed.value * 4), transform: [{ scale: 1.5 - 0.5 * landed.value }] }));
  const sceneStyle = useAnimatedStyle(() => ({ opacity: shown3d.value }));

  // What the roll tells the words and the buzz. Its sound is one track of its own (trayTrack.ts).
  const events: DiceEvents = {
    toss: (order) => { if (asked.current) setPhase('rolling'); else rolled.current?.onThrown?.(order); },
    knock: (strength) => {
      const now = Date.now();
      if (strength > 0.5 && now - lastBuzz.current > 90) { lastBuzz.current = now; void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined); }
    },
    lit: (worths) => { if (asked.current) setTally(worths); void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined); },
    total: (kind, total) => {
      // A table's roll: the page says what landed.
      if (!asked.current) rolled.current?.onLanded();
      else {
        setResult({ kind, lives: total }); setPhase('summed');
        landed.value = withTiming(1, { duration: kind === 'dud' || still ? 500 : 420, easing: kind === 'dud' || still ? Easing.out(Easing.quad) : Easing.out(Easing.back(2.4)) });
      }
      void Haptics.notificationAsync(kind === 'dud' ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    },
    over: () => { if (asked.current) setPhase('over'); else rolled.current?.onOver?.(); },
  };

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
  // The scene for a theme, made the first time it is asked for, a piece each frame so nothing else in the app waits on it for long.
  const sceneFor = async (look: Look): Promise<TrayDice | null> => {
    const known = scenes.current[look], with3d = gear.current;
    if (known || !with3d) return known ?? null;
    const { gl, renderer } = with3d, made = createTrayDice(renderer, { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, fine: FINE, still, night: look === 'dark', events, track: trayTrack });
    for (const piece of made.warm) { piece(); await new Promise<void>((done) => requestAnimationFrame(() => done())); if (gone.current || gear.current !== with3d) return null; }
    scenes.current[look] = made;
    return made;
  };
  // A roll begins: the dice back in the hand, told what to add up to, and in sight.
  const begin = async (gather = false): Promise<void> => {
    const now = asked.current;
    if (!now || !gear.current) return;
    const look = lookOf(now);
    let mine: TrayDice | null = null;
    try {
      if (!scenes.current[look]) shown3d.value = 0;
      mine = await sceneFor(look);
    } catch (e) {
      if (__DEV__) console.warn('[dice] could not be drawn: ' + String(e));
      if (!gone.current && asked.current === now) setPhase('failed');
      return;
    }
    if (asked.current !== now || !mine) return;
    trayTrack.loud(now.trial?.loud ?? 1);
    mine.ask(now.lives, now.trial?.mark);
    mine.hold(performance.now(), gather);
    shown3d.value = withTiming(1, { duration: 220 });
    loop();
    // Lifted from the tray, they can be dropped again once they hang.
    if (gather && !still) { setPhase('loading'); await new Promise<void>((done) => setTimeout(done, TRAY_LIFT)); }
    if (!gone.current && asked.current === now) setPhase('held');
  };
  /** How much of the picture's top and foot the words take, in its own pixels. */
  const room = (gl: ExpoWebGLRenderingContext): { top: number; foot: number; shift: number } => {
    const each = points.current ? gl.drawingBufferWidth / points.current : 1;
    const { top, foot } = asked.current ? LIVES_ROOM : TABLE_ROOM;
    // The page's middle, which a side panel moves off the screen's.
    return { top: (insets.top + top) * each, foot: (insets.bottom + foot) * each, shift: asked.current ? 0 : Math.round((tabled.current?.shiftX ?? 0) * each) };
  };
  // The page's table: the dice dressed for it, in the hand, in sight; and thrown, if the page has already asked.
  const lay = (): void => {
    const now = tabled.current, made = scenes.current[themeName];
    if (!now || !made || asked.current) return;
    trayTrack.loud(1);
    made.table(now.dice);
    made.hold(performance.now());
    thrown.current = null;
    shown3d.value = withTiming(1, { duration: 220 });
    loop();
    cast();
  };
  const cast = (): void => {
    const now = rolled.current, made = scenes.current[themeName];
    if (!made || asked.current || !tabled.current) return;
    if (now && thrown.current !== now.id) { thrown.current = now.id; made.rollTable(now.shows, now.colour, performance.now()); }
    else if (!now && thrown.current !== null) { thrown.current = null; made.hold(performance.now(), true); }
  };

  useEffect(() => {
    gone.current = false;
    if (!still) breath.value = withRepeat(withSequence(withTiming(0.45, { duration: 800 }), withTiming(1, { duration: 800 })), -1);
    return () => { gone.current = true; if (settling.current) clearTimeout(settling.current); trayTrack.rest(); };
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
    setTally([]); setResult(null); setInfo(false); setDrawn(null); setMissed(false); missedNow.current = false; landed.value = 0;
    seen.value = withTiming(1, { duration: 180 });
    if (failed.current) setPhase('failed');
    else if (gear.current) void begin();
    else { setPhase('loading'); shown3d.value = 0; }
    // The Android back button: nothing while the dice are still to be rolled or rolling, then the same as OK.
    if (Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { if (phaseNow.current === 'over' || phaseNow.current === 'failed' || (phaseNow.current === 'held' && missedNow.current)) doneDice(); return true; });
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
  // Three pixels to a point are as fine as the eye sees; a screen with more has them stretched. (At two the marks went soft.)
  const shrink = Math.max(1, PixelRatio.get() / 3);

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
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      scenes.current = {}; sized.current = '';
      gear.current = { gl, renderer };
      await sceneFor(themeName);
      if (stale()) return;
      lap('built');
      draw.current = (now: number): void => {
        const look = asked.current ? lookOf(asked.current) : themeName, mine = scenes.current[look];
        if (!mine) return;
        const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight, { top, foot, shift } = room(gl), to = [look, width, height, top, foot, shift].join(' ');
        if (sized.current !== to) { sized.current = to; mine.resize(width, height, top, foot, shift); }
        mine.frame(now);
        gl.endFrameEXP();
      };
      if (__DEV__ || DICE_TIMES) console.log('[dice] ready at ' + Math.round(performance.now()) + ' ms of the app; from the context: ' + took.join(', ') + '; ' + width + 'x' + height);
      readyDice();
      // Asked for while it was being made: show it now. Otherwise it waits, drawn and ready, out of sight.
      if (asked.current) void begin(); else lay();
    } catch (e) {
      if (stale()) return;
      if (__DEV__) console.warn('[dice] could not be drawn: ' + String(e));
      // No 3D on this phone: the number is said plainly, so nobody is left without their lives.
      failed.current = true;
      if (!gone.current && asked.current) setPhase('failed');
      if (!gone.current && tabled.current) failDice();
    }
  };

  // The lives are drawn on the tap (owner 2027-01-01: "I want a value on the spot"), then the dice fall to them.
  const drawLives = async (then: 'held' | 'failed'): Promise<number | null> => {
    const now = asked.current;
    if (!now?.draw) return null;
    setPhase('asking'); setMissed(false); missedNow.current = false;
    void Haptics.selectionAsync().catch(() => undefined);
    // An answer that never comes is as good as none: the dice can be tapped again (it is still the same throw).
    const lives = await Promise.race([now.draw().catch(() => null), new Promise<null>((done) => setTimeout(() => done(null), DRAW_MS))]);
    if (gone.current || asked.current !== now) return null;
    if (lives === null) { setMissed(true); missedNow.current = true; setPhase(then); }
    else setDrawn(lives);
    return lives;
  };
  const tap = async (): Promise<void> => {
    setInfo(false);
    if (phase !== 'held' || !ask) return;
    const dice = scenes.current[lookOf(ask)];
    if (ask.draw) {
      const lives = await drawLives('held');
      if (lives === null) return;
      dice?.landOn(lives);
    }
    dice?.roll(performance.now());
  };
  // No 3D on this phone: the same draw behind a button, and the number said plainly.
  const plainly = async (): Promise<void> => { if ((await drawLives('failed')) !== null) setPhase('failed'); };
  // A try-out is thrown as often as wanted.
  const again = () => {
    setTally([]); setResult(null); landed.value = 0;
    void begin(true);
  };
  points.current = size?.width ?? 0;
  const lives = drawn ?? ask?.lives ?? null, look = ask ? lookOf(ask) : themeName, page = palettes[look];
  // The words round the dice are the page's, in the theme the dice are shown in.
  const ink = { color: page.text }, faint = { color: page.textMuted };

  return (
    <Animated.View style={[styles.root, { backgroundColor: page.bg }, ask ? styles.over : null, stageStyle, ask || table ? null : OUT_OF_REACH]} onLayout={onLayout} pointerEvents={ask ? 'auto' : 'none'} accessibilityViewIsModal={!!ask} accessibilityElementsHidden={!ask} importantForAccessibility={ask ? 'yes' : 'no-hide-descendants'}>
      {phase !== 'failed' && size && (
        <Animated.View pointerEvents="none" style={[styles.scene, { width: size.width / shrink, height: size.height / shrink, transform: [{ translateX: (size.width - size.width / shrink) / 2 }, { translateY: (size.height - size.height / shrink) / 2 }, { scale: shrink }] }, sceneStyle]}>
          <GLView key={size.width + 'x' + size.height} style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
        </Animated.View>
      )}
      {!under && (
      <>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => void tap()} disabled={phase !== 'held'} accessibilityRole="button" accessibilityLabel="The dice. Tap to roll." />

      <Text fixed style={[styles.kicker, { top: insets.top + 22 }, faint]} numberOfLines={1}>{ask?.title ?? ''}</Text>
      <View style={[styles.top, { top: insets.top + 12 }]}>
        <IconButton icon={Info} label={info ? 'Hide what the marks are worth' : 'What the marks are worth'} onPress={() => setInfo((v) => !v)} color={info ? page.text : page.textMuted} />
        {info && (
          <Pressable onPress={() => setInfo(false)} accessibilityRole="text" style={[styles.info, { backgroundColor: page.surface, borderColor: page.border }]}>
            <View style={styles.infoRow}><Skull size={18} color={page.textMuted} /><Text fixed style={[styles.infoText, ink]}>{`One life less. Three skulls: ${LIVES_DUD} lives`}</Text></View>
            <View style={styles.infoRow}><Swords size={18} color={page.textMuted} /><Text fixed style={[styles.infoText, ink]}>{`One life more. Three swords: ${LIVES_LUCKY} lives`}</Text></View>
            <Text fixed style={[styles.infoText, ink]}>{`You start at ${LIVES_START}. A 0 changes nothing.`}</Text>
          </Pressable>
        )}
      </View>

      <View pointerEvents="none" style={[styles.words, { bottom: insets.bottom + 92 }]}>
        {phase === 'held' && <Animated.View style={promptStyle}><Text fixed style={[styles.prompt, ink]}>Tap to drop</Text></Animated.View>}
        {(phase === 'rolling' || phase === 'summed' || phase === 'over') && <Text fixed style={[styles.tally, faint]}>{LIVES_START}{tally.map((t, n) => <Text key={n} fixed style={[styles.tally, faint]}>{'   '}<Text fixed style={[styles.tally, { color: countColour(result?.kind ?? 'sum', look === 'dark') }]}>{(t > 0 ? '+' : t < 0 ? '\u2212' : '') + Math.abs(t)}</Text></Text>)}</Text>}
        {missed && (phase === 'held' || phase === 'failed') && <Text fixed style={[styles.missed, faint]}>Couldn&apos;t reach Arena. Try again.</Text>}
        {phase === 'failed' && lives !== null && <Text fixed style={[styles.result, ink]}>{lives} Lives</Text>}
        {result && phase !== 'failed' && (
          <Animated.View style={[styles.landed, resultStyle]} accessible accessibilityLabel={`You have ${result.lives} lives.`}>
            <Text fixed style={[styles.result, result.kind === 'sum' ? ink : { color: countColour(result.kind, look === 'dark') }]}>{result.lives} Lives</Text>
            {result.kind !== 'sum' && <Text fixed style={[styles.note, faint]}>{THREE_ALIKE[result.kind]}</Text>}
          </Animated.View>
        )}
      </View>

      {phase === 'held' && missed && (
        <View style={[styles.foot, { bottom: insets.bottom + 24 }]}>
          <StageButtons page={look} actions={[{ label: 'Later', quiet: true, onPress: doneDice }]} />
        </View>
      )}
      {(phase === 'over' || phase === 'failed') && (
        <View style={[styles.foot, { bottom: insets.bottom + 24 }]}>
          <StageButtons page={look} actions={ask?.trial && phase === 'over' ? [{ label: 'OK', onPress: doneDice }, { label: 'Roll again', quiet: true, onPress: again }] : phase === 'failed' && ask?.draw && drawn === null ? [{ label: 'Roll', onPress: () => void plainly() }, { label: 'Later', quiet: true, onPress: doneDice }] : [{ label: 'OK', onPress: doneDice }]} />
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
  kicker: { position: 'absolute', left: 60, right: 60, fontFamily: fonts.display, fontSize: 24, lineHeight: 26, letterSpacing: 1.5, textAlign: 'center' },
  words: { position: 'absolute', left: space.edge, right: space.edge, alignItems: 'center', gap: 10 },
  prompt: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: 4, textAlign: 'center', marginBottom: 50 },
  missed: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, textAlign: 'center' },
  tally: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: 2, textAlign: 'center', minHeight: 36 },
  landed: { alignItems: 'center', gap: 8 },
  result: { fontFamily: fonts.display, fontSize: 80, lineHeight: 80, letterSpacing: 3, textAlign: 'center', textTransform: 'uppercase', paddingHorizontal: 36, paddingVertical: 20, marginVertical: -20 },
  note: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, letterSpacing: 2, textAlign: 'center', textTransform: 'uppercase' },
  foot: { position: 'absolute', left: space.edge, right: space.edge },
  top: { position: 'absolute', right: space.md, alignItems: 'flex-end', gap: space.xs },
  info: { padding: space.md, gap: space.sm, borderRadius: radius.surface, borderWidth: 1 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  infoText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
});
