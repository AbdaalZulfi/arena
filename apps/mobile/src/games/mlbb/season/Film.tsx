import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { X } from 'lucide-react-native';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { FillingBar } from '@/src/games/mlbb/season/motion';
import { colors, fonts, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

/** The screen a shot is drawn on. */
export interface Stage {
  w: number;
  h: number;
  /** The picture's drawn width: things standing in it are sized by it. */
  art: number;
  /** A place in the picture (0 to 1 across and down) on the screen, whatever the screen's shape. */
  at: (x: number, y: number) => { x: number; y: number };
  /** Where words may start and must end. */
  top: number;
  bottom: number;
}

export interface Shot {
  key: string;
  /** The Blender picture behind it (1 wide, 2 tall). */
  art?: number;
  /** How much darker the picture is (0 to 1), for words standing on a busy one. */
  dim?: number;
  /** What a screen reader says. */
  label: string;
  heading?: string;
  /** The line at the foot. */
  line?: string;
  /** The picture needs the foot on a short phone: the line is left out there. */
  full?: boolean;
  view?: (stage: Stage) => ReactNode;
  /** A button at the foot, over the taps that turn the page. */
  action?: () => ReactNode;
}

/** The night the pictures fade into. It is dark in every theme, like a cinema. */
export const NIGHT = '#050A16';
export const WHITE = '#F9FAFB';
export const GREY = '#A9B4C8';

/**
 * A recap as a short film (owner 2027-01-02: "a tournament now has more personality, we can make it much better"):
 * full pictures made in Blender, one a shot, with your own people, heroes and cards standing in them. Tap the
 * right side for the next shot, the left for the one before.
 */
export function Film({ shots, loading, failed, onClose }: { shots: Shot[] | null; loading: boolean; failed: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [at, setAt] = useState<number>(0);
  const count = shots?.length ?? 0;
  const go = useCallback((step: number) => {
    const next = at + step;
    if (next < 0) return;
    if (next >= count) return onClose();
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setAt(next);
  }, [at, count, onClose]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Escape') onClose();
    };
    const page = document.defaultView;
    page?.addEventListener('keydown', onKey);
    return () => page?.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  const shot = shots?.[Math.min(at, count - 1)];
  if (!shots || !shot) {
    return (
      <View style={[styles.plain, { paddingTop: insets.top }]}>
        {loading ? <StateView loading /> : <StateView message={failed} action={{ label: 'Close', onPress: onClose }} />}
      </View>
    );
  }
  // A phone's shape on every screen: on a big one it stands in the middle.
  const h = window.height, w = Math.min(window.width, Math.round(h * 0.6));
  const top = insets.top + 58, bottom = insets.bottom + 28;
  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={[styles.sheet, { width: w }]}>
        <ShotView key={shot.key} shot={shot} w={w} h={h} top={top} bottom={bottom} />
        {/* The next picture is ready before its turn. */}
        {shots[at + 1]?.art !== undefined && <Image source={shots[at + 1]!.art} style={styles.ready} />}
        <View style={[styles.bars, { top: insets.top + 12 }]} pointerEvents="none">
          {shots.map((s, i) => (i === at ? <FillingBar key={`${s.key}-on`} style={styles.bar} on={styles.barOn} /> : <View key={s.key} style={[styles.bar, i < at && styles.barOn]} />))}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={at === 0} onPress={() => go(-1)} style={[styles.tap, { top, left: 0, width: w * 0.33 }]} />
        <Pressable accessibilityRole="button" accessibilityLabel={at === count - 1 ? 'Close' : 'Next'} onPress={() => go(1)} style={[styles.tap, { top, right: 0, width: w * 0.67 }]} />
        {shot.action && <View style={[styles.action, { bottom }]}>{shot.action()}</View>}
        <View style={[styles.close, { top: insets.top + 18 }]}>
          <IconButton icon={X} label="Close" onPress={onClose} color={WHITE} />
        </View>
      </View>
    </View>
  );
}

function ShotView({ shot, w, h, top, bottom }: { shot: Shot; w: number; h: number; top: number; bottom: number }) {
  // The camera settles as the shot opens: the picture and whoever stands in it move as one.
  const still = useReducedMotion();
  const t = useSharedValue<number>(still ? 1 : 0);
  useEffect(() => {
    if (!still) t.value = withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) });
  }, [t, still]);
  const camera = useAnimatedStyle(() => ({ opacity: Math.min(1, t.value * 3), transform: [{ scale: 1.09 - 0.09 * t.value }] }));
  const art = Math.max(w, h / 2), tall = art * 2;
  const stage: Stage = { w, h, art, top, bottom, at: (x, y) => ({ x: w / 2 + (x - 0.5) * art, y: h / 2 + (y - 0.5) * tall }) };
  return (
    <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={shot.label}>
      <Animated.View style={[StyleSheet.absoluteFill, camera]} pointerEvents="none">
        {shot.art !== undefined && <Image source={shot.art} style={{ position: 'absolute', left: (w - art) / 2, top: (h - tall) / 2, width: art, height: tall }} contentFit="cover" />}
        <Svg style={StyleSheet.absoluteFill} width={w} height={h}>
          <Defs>
            <LinearGradient id="filmTop" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={NIGHT} stopOpacity={0.8} /><Stop offset="1" stopColor={NIGHT} stopOpacity={0} /></LinearGradient>
            <LinearGradient id="filmFoot" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={NIGHT} stopOpacity={0} /><Stop offset="0.6" stopColor={NIGHT} stopOpacity={0.82} /><Stop offset="1" stopColor={NIGHT} stopOpacity={1} /></LinearGradient>
          </Defs>
          {shot.dim !== undefined && <Rect width={w} height={h} fill={NIGHT} opacity={shot.dim} />}
          <Rect width={w} height={h * 0.24} fill="url(#filmTop)" />
          <Rect y={h * 0.66} width={w} height={h * 0.34} fill="url(#filmFoot)" />
        </Svg>
        {shot.view?.(stage)}
      </Animated.View>
      {shot.heading && <Text fixed accessibilityRole="header" numberOfLines={1} style={[styles.heading, { top: top + 6 }]}>{shot.heading}</Text>}
      {shot.line && !(shot.full && h < 700) && <Text style={[styles.line, { bottom: bottom + 8 }]} color={WHITE}>{shot.line}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: NIGHT, alignItems: 'center' },
  plain: { flex: 1, backgroundColor: colors.bg },
  sheet: { flex: 1, overflow: 'hidden' },
  action: { position: 'absolute', left: space.edge, right: space.edge },
  ready: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  bars: { position: 'absolute', left: space.lg, right: space.lg, flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(249,250,251,0.22)' },
  barOn: { backgroundColor: WHITE },
  tap: { position: 'absolute', bottom: 0 },
  close: { position: 'absolute', right: space.sm },
  heading: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontFamily: fonts.display, fontSize: 40, lineHeight: 42, paddingTop: 3, letterSpacing: 0.8, color: WHITE },
  line: { position: 'absolute', left: space.section, right: space.section, textAlign: 'center', fontSize: 18, lineHeight: 25 },
});
