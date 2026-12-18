import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Picked, Square } from '@/src/core/faces/photoUpload';
import { useLayout } from '@/src/theme/layout';
import { colors, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Text } from '@/src/ui/Text';

const MAX_ZOOM = 4;

/**
 * Arena's own square crop (the browser's file picker has none): the picture under a fixed circle; drag
 * to move it, pinch to zoom. The square always stays covered. Same on phones and the web.
 */
export function PhotoCropper({ picked, busy, error, onUse, onCancel }: {
  picked: Picked;
  busy: boolean;
  /** Why it couldn't be saved, said here: this screen covers the page and its toasts. */
  error?: string | null;
  onUse: (square: Square) => void;
  onCancel: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { pageWidth: width } = useLayout();
  const side = Math.min(width - space.edge * 2, 360);
  // At zoom 1 the picture's shorter side fills the square.
  const base = side / Math.min(picked.width, picked.height);
  const zoom = useSharedValue(1);
  const startZoom = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const [, setTick] = useState(0);

  const clamp = (z: number, x: number, y: number) => {
    'worklet';
    const maxX = Math.max(0, (picked.width * base * z - side) / 2);
    const maxY = Math.max(0, (picked.height * base * z - side) / 2);
    return [Math.min(maxX, Math.max(-maxX, x)), Math.min(maxY, Math.max(-maxY, y))];
  };

  const pan = Gesture.Pan()
    .onStart(() => {
      startX.value = tx.value;
      startY.value = ty.value;
    })
    .onUpdate((e) => {
      const [x, y] = clamp(zoom.value, startX.value + e.translationX, startY.value + e.translationY);
      tx.value = x;
      ty.value = y;
    })
    .onEnd(() => runOnJS(setTick)(Date.now()));
  const pinch = Gesture.Pinch()
    .onStart(() => {
      startZoom.value = zoom.value;
    })
    .onUpdate((e) => {
      zoom.value = Math.min(MAX_ZOOM, Math.max(1, startZoom.value * e.scale));
      const [x, y] = clamp(zoom.value, tx.value, ty.value);
      tx.value = x;
      ty.value = y;
    });
  const gesture = Gesture.Simultaneous(pan, pinch);

  const picture = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: zoom.value }],
  }));

  const use = () => {
    const scale = base * zoom.value;
    const cut = side / scale;
    const cx = picked.width / 2 - tx.value / scale;
    const cy = picked.height / 2 - ty.value / scale;
    const originX = Math.min(Math.max(0, cx - cut / 2), picked.width - cut);
    const originY = Math.min(Math.max(0, cy - cut / 2), picked.height - cut);
    onUse({ originX, originY, side: cut });
  };

  return (
    <Modal visible animationType="fade" onRequestClose={onCancel} transparent={false}>
      <GestureHandlerRootView style={[styles.root, { paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.lg }]}>
        <Text variant="title" style={styles.center}>Your photo</Text>
        <Text muted style={styles.center}>Drag to move, pinch to zoom.</Text>
        <View style={styles.stage}>
          <GestureDetector gesture={gesture}>
            <View style={{ width: side, height: side, overflow: 'hidden', borderRadius: side / 2, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.text }}>
              <Animated.View
                style={[
                  {
                    position: 'absolute',
                    width: picked.width * base,
                    height: picked.height * base,
                    left: (side - picked.width * base) / 2,
                    top: (side - picked.height * base) / 2,
                  },
                  picture,
                ]}>
                <Image source={{ uri: picked.uri }} style={styles.fill} contentFit="fill" />
              </Animated.View>
            </View>
          </GestureDetector>
        </View>
        <View style={styles.footer}>
          {error && <Text variant="small" color={colors.danger} style={styles.center}>{error}</Text>}
          <Button title="Use" busy={busy} onPress={use} />
          <Button title="Cancel" kind="quiet" onPress={onCancel} disabled={busy} />
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.edge, gap: space.sm },
  center: { textAlign: 'center' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  fill: { width: '100%', height: '100%' },
  footer: { gap: space.sm },
});
