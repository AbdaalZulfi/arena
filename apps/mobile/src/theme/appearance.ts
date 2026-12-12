import * as Updates from 'expo-updates';
import { Appearance, DevSettings, Platform } from 'react-native';

import { kv } from '@/src/core/storage/kv';

/** The Appearance setting (PLAN.md 9.3b): follow the phone, or always light or dark. */
export type AppearanceChoice = 'system' | 'light' | 'dark';
export type ThemeName = 'light' | 'dark';

const KEY = 'appearance';

export function storedAppearance(): AppearanceChoice {
  const v = kv.getString(KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

/** The phone's (or browser's) scheme right now. Dark when it doesn't say. */
export function systemTheme(): ThemeName {
  return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
}

export function resolveTheme(choice: AppearanceChoice): ThemeName {
  return choice === 'system' ? systemTheme() : choice;
}

/**
 * Stores the choice. Styles are created once at start-up, so a different theme needs a restart:
 * resolves to true when one was started.
 */
export async function chooseAppearance(choice: AppearanceChoice, running: ThemeName): Promise<boolean> {
  if (choice === 'system') kv.remove(KEY);
  else kv.set(KEY, choice);
  if (resolveTheme(choice) === running) return false;
  restartIntoTheme();
  return true;
}

/** Start Arena again, so styles are created in the theme now in effect. */
export function restartIntoTheme(): void {
  if (Platform.OS === 'web') globalThis.location?.reload();
  else if (__DEV__ || !Updates.isEnabled) DevSettings.reload();
  else void Updates.reloadAsync();
}
