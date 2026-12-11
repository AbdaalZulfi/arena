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

import { colors, radius, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

interface Props {
  ref: RefObject<BottomSheetModal | null>;
  title: string;
  /** Defaults to fitting its content. */
  snapPoints?: string[];
  onDismiss?: () => void;
  /** Icon buttons in the header, before the close icon (e.g. delete). */
  actions?: ReactNode;
  children: ReactNode;
}

/** A titled bottom sheet with a close icon (Gorhom, PLAN.md 8). Content scrolls. */
export function Sheet({ ref, title, snapPoints, onDismiss, actions, children }: Props) {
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
      snapPoints={snapPoints}
      enableDynamicSizing={!snapPoints}
      onDismiss={onDismiss}
      backdropComponent={backdrop}
      backgroundStyle={styles.sheet}
      handleIndicatorStyle={styles.handle}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore">
      <BottomSheetScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space.section }]}>
        <View style={styles.header}>
          <Text variant="heading" style={styles.flex} numberOfLines={1}>
            {title}
          </Text>
          {actions}
          <IconButton icon={X} label="Close" onPress={() => ref.current?.dismiss()} />
        </View>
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
