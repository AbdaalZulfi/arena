import { useQuery } from '@tanstack/react-query';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

import { useApi, useSession } from '@/src/core/session/SessionProvider';

/**
 * Is this Android app current (PLAN.md 3.10)? By its runtime version, the fingerprint of the native
 * code: a new APK has a new one. Null on the web, in development, or signed out.
 */
export function useAndroidRelease() {
  const api = useApi();
  const { me } = useSession();
  const runtime = Platform.OS === 'android' && Updates.isEnabled ? Updates.runtimeVersion : null;
  return useQuery({
    queryKey: ['app', 'android', runtime, me?.id ?? null],
    enabled: !!runtime && !!me,
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const { data } = await api.GET('/v1/app/android', { params: { query: { runtime: runtime! } } });
      return data ? { ...data, runtime: runtime! } : null;
    },
  });
}
