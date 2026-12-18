import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, type ComponentRef, type ReactNode } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { colors, radius } from '@/src/theme/tokens';

const ROW = 44;
const ROWS = 5;
const PAD = ((ROWS - 1) / 2) * ROW;
// How a row looks 3, 2, 1 rows below the band, in it, and 1, 2, 3 above: it turns away like the face of a
// drum, shrinks, fades, and closes up towards the band (a drum's rows bunch at its top and bottom).
const AWAY = [-3, -2, -1, 0, 1, 2, 3];
const TURN = ['-72deg', '-50deg', '-26deg', '0deg', '26deg', '50deg', '72deg'];
const SIZE = [0.62, 0.76, 0.9, 1, 0.9, 0.76, 0.62];
const SHOWN = [0, 0.2, 0.5, 1, 0.5, 0.2, 0];
const CLOSER = [-0.9, -0.38, -0.08, 0, 0.08, 0.38, 0.9].map((k) => k * ROW);

// The gesture handler's scroller, so it scrolls inside a bottom sheet; animated, so rows follow the finger.
const Scroller = Animated.createAnimatedComponent(ScrollView);

/**
 * A drum to choose one of a list (owner 2026-12-19: Ionic's ion-picker, the iOS one): the row in the
 * filled band is the choice, and the rows above and below turn away, shrink and fade as on a wheel. Scroll
 * it or tap a row. There is always a choice: it starts on `value`, or a little way in, and says so through
 * `onChange`. Put it in a `Sheet` with `fixed`, so the sheet doesn't scroll or drag under it.
 */
export function Wheel<T extends string>({ items, value, onChange, render }: {
  items: T[];
  /** The choice; null: none yet, and the wheel makes one. */
  value: T | null;
  onChange: (item: T) => void;
  /** A row's content, centred. */
  render: (item: T) => ReactNode;
}) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // With no value it starts a little way in, so the drum is full above and below the band.
  const start = useRef(value == null ? Math.min((ROWS - 1) / 2, items.length - 1) : Math.max(0, items.indexOf(value))).current;
  const y = useRef(new Animated.Value(start * ROW)).current;
  // What the scroll handler reads, without being made again: the list, the choice told last, who to tell.
  const now = useRef({ items, told: value, onChange });
  now.current.items = items;
  now.current.onChange = onChange;

  const tell = (item: T | undefined) => {
    if (item == null || now.current.told === item) return false;
    now.current.told = item;
    now.current.onChange(item);
    return true;
  };

  // Whoever uses the wheel hears where it starts.
  useEffect(() => {
    if (start > 0) scroll.current?.scrollTo({ y: start * ROW, animated: false });
    tell(now.current.items[start]);
    // Once, when the wheel appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // One scroll event and one set of row styles for the wheel's life: made again on every render they would
  // be detached and re-attached while the wheel turns (every row it passes re-renders whoever holds `value`).
  const onScroll = useRef(
    Animated.event([{ nativeEvent: { contentOffset: { y } } }], {
      useNativeDriver: Platform.OS !== 'web',
      listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const list = now.current.items;
        const i = Math.min(list.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.y / ROW)));
        if (tell(list[i])) Haptics.selectionAsync().catch(() => undefined);
      },
    }),
  ).current;
  const faces = useMemo(
    () =>
      items.map((_, i) => {
        const from = AWAY.map((d) => (i + d) * ROW);
        const along = (to: number[] | string[]) => y.interpolate({ inputRange: from, outputRange: to as number[], extrapolate: 'clamp' });
        return [styles.face, { opacity: along(SHOWN), transform: [{ translateY: along(CLOSER) }, { perspective: 600 }, { rotateX: along(TURN) }, { scale: along(SIZE) }] }];
      }),
    [items.length, y],
  );

  return (
    <View style={styles.wheel} accessibilityRole="radiogroup">
      <View style={styles.band} pointerEvents="none" />
      <Scroller ref={scroll} style={[styles.scroll, webSnap]} contentContainerStyle={styles.rows} showsVerticalScrollIndicator={false}
        snapToInterval={ROW} decelerationRate="fast" scrollEventThrottle={16} nestedScrollEnabled onScroll={onScroll}>
        {items.map((item, i) => (
          <Pressable key={item} accessibilityRole="radio" accessibilityLabel={item} accessibilityState={{ checked: item === value }}
            onPress={() => scroll.current?.scrollTo({ y: i * ROW, animated: true })} style={[styles.row, webRow]}>
            <Animated.View style={faces[i]}>{render(item)}</Animated.View>
          </Pressable>
        ))}
      </Scroller>
    </View>
  );
}

// Browsers snap with CSS; phones with snapToInterval.
const webSnap = Platform.OS === 'web' ? ({ scrollSnapType: 'y mandatory' } as object) : null;
const webRow = Platform.OS === 'web' ? ({ scrollSnapAlign: 'center' } as object) : null;

const styles = StyleSheet.create({
  wheel: { height: ROW * ROWS, justifyContent: 'center' },
  band: { position: 'absolute', left: 0, right: 0, top: PAD, height: ROW, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  scroll: { height: ROW * ROWS },
  rows: { paddingVertical: PAD },
  row: { height: ROW },
  face: { height: ROW, alignItems: 'center', justifyContent: 'center' },
});
