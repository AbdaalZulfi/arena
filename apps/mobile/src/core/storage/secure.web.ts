/**
 * Web build (dev preview only): there is no secure store in a browser, so this uses localStorage.
 * Phones always use expo-secure-store (secure.ts).
 */
export const secure = {
  get: async (key: string): Promise<string | null> => globalThis.localStorage?.getItem(key) ?? null,
  set: async (key: string, value: string): Promise<void> => globalThis.localStorage?.setItem(key, value),
  remove: async (key: string): Promise<void> => globalThis.localStorage?.removeItem(key),
};
