import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { X } from 'lucide-react-native';
import { useCallback, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUiScale } from '@/src/theme/scale';
import { colors, radius, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

interface Props {
  ref: RefObject<BottomSheetModal | null>;
  title: string;
  /** Replaces the title text with your own control (e.g. a selector); `title` stays as its fallback. */
  heading?: ReactNode;
  /** Defaults to fitting its content. */
  snapPoints?: string[];
  /** In small windows (split screen, pop-up) open tall (92%) instead of fitting the content. */
  tallWhenSmall?: boolean;
  onDismiss?: () => void;
  /**
   * Opened from inside another sheet: "push" keeps that one open underneath (Gorhom's default,
   * "switch", hides it and could fail to bring it back on web).
   */
  stack?: "push" | "switch";
  /** false: no close icon; the backdrop or a swipe down closes it (one-action sheets). */
  closable?: boolean;
  /** Icon buttons in the header, before the close icon (e.g. delete). */
  actions?: ReactNode;
  /** No header row: the content draws its own top (the profile sheet). `title` stays its name. */
  hideHeader?: boolean;
  children: ReactNode;
}

/** A titled bottom sheet with a close icon (Gorhom, PLAN.md 8). Content scrolls. */
export function Sheet({ ref, title, heading, snapPoints, tallWhenSmall, onDismiss, stack, closable = true, actions, hideHeader, children }: Props) {
  const small = useUiScale() < 0.9;
  const points = snapPoints ?? (tallWhenSmall && small ? ['92%'] : undefined);
  const insets = useSafeAreaInsets();
  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.6} />
    ),
    [],
  );
  return (
    <BottomSheetModal
      ref={ref}
      snapPoints={points}
      enableDynamicSizing={!points}
      onDismiss={onDismiss}
      stackBehavior={stack ?? "switch"}
      backdropComponent={backdrop}
      backgroundStyle={styles.sheet}
      handleIndicatorStyle={styles.handle}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore">
      <BottomSheetScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space.section }]}>
        {!hideHeader && (
        <View style={styles.header}>
          {heading ? (
            <View style={styles.flex}>{heading}</View>
          ) : (
            <Text variant="heading" style={styles.flex} numberOfLines={1}>
              {title}
            </Text>
          )}
          {actions}
          {closable && <IconButton icon={X} label="Close" onPress={() => ref.current?.dismiss()} />}
        </View>
        )}
        {children}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

/** The sheet helpers a caller needs: open with `present()`, close with `dismiss()`. */
export const sheetStyles = StyleSheet.create({
  gap: { gap: space.md },
});

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderRadius: 0, borderTopLeftRadius: radius.surface, borderTopRightRadius: radius.surface },
  handle: { backgroundColor: colors.track },
  header: { flexDirection: 'row', alignItems: 'center', marginRight: -space.sm },
  body: { paddingHorizontal: space.edge, gap: space.md },
  flex: { flex: 1 },
});
