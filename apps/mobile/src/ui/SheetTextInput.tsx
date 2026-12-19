import { BottomSheetTextInput, useBottomSheetInternal } from '@gorhom/bottom-sheet';
import type { ComponentProps, ComponentRef, Ref } from 'react';
import { Platform, TextInput } from 'react-native';

/** What a ref to the input gives you (focus, blur). */
export type SheetTextInputRef = ComponentRef<typeof TextInput>;
type Props = Omit<ComponentProps<typeof TextInput>, 'ref'> & { ref?: Ref<SheetTextInputRef> };

/**
 * A text input for what phones show inside a bottom sheet. In a sheet it's Gorhom's input (it moves the
 * sheet with the keyboard). Anywhere else it's a plain TextInput: the web build (BottomSheetTextInput
 * calls a TextInput API that React Native Web doesn't have), and a tablet or desktop, where the same
 * form sits on the page or in a side panel. Gorhom's input outside a sheet throws, which took the whole
 * app down on a tablet right after signing in: Settings draws "Your name" on the page there (owner
 * report 2026-12-19). Pass `ref` to focus it.
 */
export function SheetTextInput({ ref, ...props }: Props) {
  const inSheet = useBottomSheetInternal(true) !== null;
  return Platform.OS === 'web' || !inSheet ? (
    <TextInput ref={ref} {...props} />
  ) : (
    <BottomSheetTextInput ref={ref as never} {...props} />
  );
}
