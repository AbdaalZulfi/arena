import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import type { ComponentProps, ComponentRef, Ref } from 'react';
import { Platform, TextInput } from 'react-native';

/** What a ref to the input gives you (focus, blur). */
export type SheetTextInputRef = ComponentRef<typeof TextInput>;
type Props = Omit<ComponentProps<typeof TextInput>, 'ref'> & { ref?: Ref<SheetTextInputRef> };

/**
 * A text input inside a bottom sheet. Phones use Gorhom's input (it moves the sheet with the
 * keyboard); the web build uses a plain TextInput, because BottomSheetTextInput calls a
 * TextInput API that React Native Web doesn't have. Pass `ref` to focus it.
 */
export function SheetTextInput({ ref, ...props }: Props) {
  return Platform.OS === 'web' ? (
    <TextInput ref={ref} {...props} />
  ) : (
    <BottomSheetTextInput ref={ref as never} {...props} />
  );
}
