import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, SlideInRight, SlideOutRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { closeTop, useBackCloses } from '@/src/ui/back';
import { Text } from '@/src/ui/Text';
import { useKeyboardHeight } from '@/src/ui/useKeyboardHeight';

/** How wide the panel is; never wider than the window less a strip of the page behind it. */
const WIDTH = 380;

/**
 * A panel that slides in from the right over the page, on tablets and desktops (owner 2026-12-19: settings
 * that phones keep in a bottom sheet belong behind a button there too, in a side panel, not spread over the
 * page). A tap beside it, or its close button, closes it. Phones use a bottom sheet (`Sheet`) instead.
 */
export function SidePanel({ open, title, onClose, children, width = WIDTH }: { open: boolean; title: string; onClose: () => void; children: ReactNode; /** For a panel that holds a page of its own (a player's season). */ width?: number }) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  // Back closes it, in a browser too. The panel is a window of its own, so Android tells it of Back and not
  // the app: it passes that on, and a sheet opened from inside the panel closes before the panel does.
  useBackCloses(open, onClose);
  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={() => void (closeTop() || onClose())} statusBarTranslucent>
      {/* The panel is a window of its own on a phone or tablet: a sheet opened from inside it (a new player's
          login, a new league) has to be hosted in here, or it opens behind the panel. */}
      <GestureHandlerRootView style={styles.host}>
      <BottomSheetModalProvider>
      <View style={styles.root}>
        <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={StyleSheet.absoluteFill}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Close ${title}`} onPress={onClose} style={styles.scrim} />
        </Animated.View>
        <Animated.View entering={SlideInRight.duration(220)} exiting={SlideOutRight.duration(160)}
          style={[styles.panel, { width, paddingTop: insets.top + space.sm, paddingBottom: insets.bottom }]} accessibilityViewIsModal>
          <View style={styles.head}>
            <Text variant="heading" accessibilityRole="header" style={styles.flex} numberOfLines={1}>
              {title}
            </Text>
            <IconButton icon={X} label="Close" onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={[styles.body, keyboard > 0 && { paddingBottom: keyboard }]} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </Animated.View>
      </View>
      </BottomSheetModalProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1 },
  root: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' },
  scrim: { flex: 1, backgroundColor: colors.scrim },
  panel: { maxWidth: '88%', height: '100%', backgroundColor: colors.surface, borderLeftWidth: 1, borderLeftColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.lg, paddingRight: space.sm, minHeight: 52 },
  body: { paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.section },
  flex: { flex: 1 },
});
