import * as SecureStore from 'expo-secure-store';

/** The refresh token lives in the OS keychain / keystore (PLAN.md 7). */
export const secure = {
  get: (key: string): Promise<string | null> => SecureStore.getItemAsync(key),
  set: (key: string, value: string): Promise<void> => SecureStore.setItemAsync(key, value),
  remove: (key: string): Promise<void> => SecureStore.deleteItemAsync(key),
};
