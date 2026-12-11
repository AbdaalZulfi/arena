/**
 * Web build (the iPhone home-screen app and the dev preview): a browser has no secure store, so this
 * uses localStorage. The page loads no third-party scripts. The native apps use expo-secure-store (secure.ts).
 */
export const secure = {
  get: async (key: string): Promise<string | null> => globalThis.localStorage?.getItem(key) ?? null,
  set: async (key: string, value: string): Promise<void> => globalThis.localStorage?.setItem(key, value),
  remove: async (key: string): Promise<void> => globalThis.localStorage?.removeItem(key),
};
