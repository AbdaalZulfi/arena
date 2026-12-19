import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * How much of the bottom of the window the on-screen keyboard covers right now (0 when it's away, and
 * always in a browser). The app draws edge to edge, so Android no longer shrinks the window for the
 * keyboard: a list under a search field adds this as room at its end, so its last rows can be scrolled
 * into view above the keyboard (owner report 2026-12-19: the keyboard sat over the page on a tablet).
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState<number>(0);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}
