import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryClient } from '@tanstack/react-query';

import { kv } from '@/src/core/storage/kv';

/**
 * Server data cache. Persisted to MMKV so the app opens on the last synced data instantly and then
 * refetches (PLAN.md 12).
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 7 * 24 * 60 * 60 * 1000, // keep a week, so a cold offline launch still has data
      retry: 1,
    },
  },
});

export const queryPersister = createSyncStoragePersister({
  storage: { getItem: kv.getString, setItem: kv.set, removeItem: kv.remove },
  key: 'arena-query-cache',
});
