import { createMMKV } from 'react-native-mmkv';

/** Fast synchronous storage for non-secret things: the query cache, the chosen league. */
const mmkv = createMMKV({ id: 'arena' });

export const kv = {
  getString: (key: string): string | null => mmkv.getString(key) ?? null,
  set: (key: string, value: string): void => mmkv.set(key, value),
  remove: (key: string): void => {
    mmkv.remove(key);
  },
};
