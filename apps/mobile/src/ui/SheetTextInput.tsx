import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import type { ComponentProps } from 'react';
import { Platform, TextInput } from 'react-native';

type Props = Omit<ComponentProps<typeof TextInput>, 'ref'>;

/**
 * A text input inside a bottom sheet. Phones use Gorhom's input (it moves the sheet with the
 * keyboard); the web dev preview uses a plain TextInput, because BottomSheetTextInput calls a
 * TextInput API that React Native Web doesn't have.
 */
export function SheetTextInput(props: Props) {
  return Platform.OS === 'web' ? <TextInput {...props} /> : <BottomSheetTextInput {...props} />;
}
