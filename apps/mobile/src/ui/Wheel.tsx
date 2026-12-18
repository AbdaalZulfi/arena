import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { colors, radius } from '@/src/theme/tokens';

const ROW = 52;
const ROWS = 5;
const PAD = ((ROWS - 1) / 2) * ROW;

/**
 * A wheel to choose one of a list (owner 2026-12-18: "a small bottom sheet where you just scroll up and
 * down", like a phone's own picker): five rows high, the row in the middle band is the choice, the rows
 * above and below fade. Scroll it or tap a row. There is always a choice: it starts on `value`, or a
 * little way in, and says so through `onChange`. Put it in a `Sheet` with `fixed`, so the sheet doesn't scroll
 * or drag under it.
 */
export function Wheel<T extends string>({ items, value, onChange, render, label }: {
  items: T[];
  value: T | null;
  onChange: (item: T) => void;
  /** A row's content; `on`: it's the one in the band. */
  render: (item: T, on: boolean) => ReactNode;
  label: (item: T) => string;
}) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // With no value it starts a little way in, so the wheel is full above and below the band.
  const start = value == null ? Math.min((ROWS - 1) / 2, items.length - 1) : Math.max(0, items.indexOf(value));
  const [at, setAt] = useState<number>(start);
  const told = useRef<T | null>(value);

  // Whoever uses the wheel hears where it starts.
  useEffect(() => {
    if (start > 0) scroll.current?.scrollTo({ y: start * ROW, animated: false });
    const first = items[start];
    if (first != null && told.current !== first) {
      told.current = first;
      onChange(first);
    }
    // Once, when the wheel appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const moved = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.min(items.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.y / ROW)));
    if (i === at) return;
    setAt(i);
    const item = items[i]!;
    if (told.current !== item) {
      told.current = item;
      Haptics.selectionAsync().catch(() => undefined);
      onChange(item);
    }
  };

  return (
    <View style={styles.wheel} accessibilityRole="radiogroup">
      <View style={styles.band} pointerEvents="none" />
      <ScrollView ref={scroll} style={[styles.scroll, webSnap]} contentContainerStyle={styles.rows} showsVerticalScrollIndicator={false}
        snapToInterval={ROW} decelerationRate="fast" scrollEventThrottle={16} onScroll={moved} nestedScrollEnabled>
        {items.map((item, i) => {
          const away = Math.abs(i - at);
          return (
            <Pressable key={item} accessibilityRole="radio" accessibilityLabel={label(item)} accessibilityState={{ checked: i === at }}
              onPress={() => scroll.current?.scrollTo({ y: i * ROW, animated: true })}
              style={[styles.row, webRow, { opacity: away === 0 ? 1 : away === 1 ? 0.55 : 0.28 }]}>
              {render(item, i === at)}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// Browsers snap with CSS; phones with snapToInterval.
const webSnap = Platform.OS === 'web' ? ({ scrollSnapType: 'y mandatory' } as object) : null;
const webRow = Platform.OS === 'web' ? ({ scrollSnapAlign: 'center' } as object) : null;

const styles = StyleSheet.create({
  wheel: { height: ROW * ROWS, justifyContent: 'center' },
  band: { position: 'absolute', left: 0, right: 0, top: PAD, height: ROW, borderRadius: radius.control, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  scroll: { height: ROW * ROWS },
  rows: { paddingVertical: PAD },
  row: { height: ROW, justifyContent: 'center' },
});
