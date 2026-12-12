import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Appearance } from 'react-native';

import { restartIntoTheme, storedAppearance, systemTheme } from '@/src/theme/appearance';
import { themeName } from '@/src/theme/tokens';

/**
 * With "Match my phone" on, follow the phone live (user decision 2026-12-12): when it switches
 * between light and dark, Arena restarts into the new theme straight away, except on Face-off,
 * where a restart would lose the match being entered; there it waits until you leave the screen.
 */
export function useFollowSystemTheme(): void {
  const pathname = usePathname();
  const onFaceOff = pathname.startsWith('/face-off');
  const pending = useRef<boolean>(false);

  useEffect(() => {
    const sub = Appearance.addChangeListener(() => {
      if (storedAppearance() !== 'system' || systemTheme() === themeName) {
        pending.current = false;
        return;
      }
      pending.current = true;
      if (!onFaceOff) restartIntoTheme();
    });
    return () => sub.remove();
  }, [onFaceOff]);

  // Left Face-off with a switch waiting: apply it now.
  useEffect(() => {
    if (!onFaceOff && pending.current && storedAppearance() === 'system' && systemTheme() !== themeName) restartIntoTheme();
  }, [onFaceOff]);
}
