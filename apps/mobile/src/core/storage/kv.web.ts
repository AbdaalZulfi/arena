/** Web build (dev preview only): localStorage stands in for MMKV. */
export const kv = {
  getString: (key: string): string | null => globalThis.localStorage?.getItem(key) ?? null,
  set: (key: string, value: string): void => globalThis.localStorage?.setItem(key, value),
  remove: (key: string): void => globalThis.localStorage?.removeItem(key),
};
