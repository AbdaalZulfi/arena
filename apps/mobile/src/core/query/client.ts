import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryClient } from '@tanstack/react-query';
import { removeOldestQuery } from '@tanstack/react-query-persist-client';
import Constants from 'expo-constants';

import { kv } from '@/src/core/storage/kv';

const WEEK = 7 * 24 * 60 * 60 * 1000;

/**
 * Server data cache. Persisted to MMKV so the app opens on the last synced data instantly and then
 * refetches (PLAN.md 12).
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: WEEK, // keep a week, so a cold offline launch still has data
      retry: 1,
    },
  },
});

export const queryPersister = createSyncStoragePersister({
  storage: { getItem: kv.getString, setItem: kv.set, removeItem: kv.remove },
  key: 'arena-query-cache',
  // When the device's storage is full (a browser's ~5 MB), drop the oldest query and try again instead
  // of silently keeping an old copy.
  retry: removeOldestQuery,
});

/**
 * How the saved copy is restored: kept a week like the cache, and thrown away when the app version
 * changes, so data saved in an older shape is never read back as the new one.
 */
export const persistOptions = {
  persister: queryPersister,
  maxAge: WEEK,
  buster: Constants.expoConfig?.version ?? 'dev',
};
