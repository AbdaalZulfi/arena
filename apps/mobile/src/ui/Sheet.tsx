import {
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetView,
  type BottomSheetBackdropProps,
  type BottomSheetFooterProps,
} from '@gorhom/bottom-sheet';
import { X } from 'lucide-react-native';
import { useCallback, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLayout } from '@/src/theme/layout';
import { useUiScale } from '@/src/theme/scale';
import { colors, radius, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { useSheetBack } from '@/src/ui/back';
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
  /** Stays at the bottom of the sheet while the content scrolls: the one primary button of a long sheet. */
  footer?: ReactNode;
  /**
   * The content has its own scroller (a Wheel): the sheet neither scrolls nor drags by its content, only by
   * its handle, so the two never fight over a finger.
   */
  fixed?: boolean;
  children: ReactNode;
}

/** A titled bottom sheet with a close icon (Gorhom, PLAN.md 8). Content scrolls, unless it's `fixed`. */
export function Sheet({ ref, title, heading, snapPoints, tallWhenSmall, onDismiss, stack, closable = true, actions, hideHeader, footer, fixed, children }: Props) {
  const small = useUiScale() < 0.9;
  const points = snapPoints ?? (tallWhenSmall && small ? ['92%'] : undefined);
  const insets = useSafeAreaInsets();
  const side = useSheetSide();
  // Back closes it (Android's back key and gesture, a browser's Back) and the page stays.
  const back = useSheetBack(() => ref.current?.dismiss(), { onDismiss });
  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.6} />
    ),
    [],
  );
  const pinned = useCallback(
    (props: BottomSheetFooterProps) => (
      <BottomSheetFooter {...props}>
        <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>{footer}</View>
      </BottomSheetFooter>
    ),
    [footer, insets.bottom],
  );
  const body = [styles.body, { paddingBottom: insets.bottom + space.section + (footer ? FOOTER : 0) }];
  const content = (
    <>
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
    </>
  );
  return (
    <BottomSheetModal
      ref={ref}
      snapPoints={points}
      enableDynamicSizing={!points}
      {...back}
      stackBehavior={stack ?? "switch"}
      backdropComponent={backdrop}
      footerComponent={footer ? pinned : undefined}
      style={side}
      backgroundStyle={styles.sheet}
      handleIndicatorStyle={styles.handle}
      enableContentPanningGesture={!fixed}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore">
      {fixed ? (
        <BottomSheetView style={body}>
          {content}
        </BottomSheetView>
      ) : (
        <BottomSheetScrollView contentContainerStyle={body}>
          {content}
        </BottomSheetScrollView>
      )}
    </BottomSheetModal>
  );
}

/**
 * Tablets and desktops (PLAN.md 8): a sheet is at most 560 px wide, centred, instead of the window's
 * whole width. Pass the result as a BottomSheetModal's `style`.
 */
export function useSheetSide() {
  const { wide } = useLayout();
  const { width } = useWindowDimensions();
  return wide ? { marginHorizontal: Math.max(0, (width - 560) / 2) } : undefined;
}

/** The sheet helpers a caller needs: open with `present()`, close with `dismiss()`. */
export const sheetStyles = StyleSheet.create({
  gap: { gap: space.md },
});

/** Room the pinned footer takes over the content: a button and its padding. */
const FOOTER = 72;

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderRadius: 0, borderTopLeftRadius: radius.surface, borderTopRightRadius: radius.surface },
  handle: { backgroundColor: colors.track },
  header: { flexDirection: 'row', alignItems: 'center', marginRight: -space.sm },
  body: { paddingHorizontal: space.edge, gap: space.md },
  flex: { flex: 1 },
  footer: { paddingHorizontal: space.edge, paddingTop: space.md, backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
