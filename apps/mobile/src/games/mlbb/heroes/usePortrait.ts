import type { ImageSource } from 'expo-image';
import { useEffect, useState } from 'react';

import { API_URL } from '@/src/core/config';
import { useSession } from '@/src/core/session/SessionProvider';

/**
 * A hero's portrait from our API (PLAN.md 10), for signed-in users only; null for guests or heroes
 * without one, so the tile shows initials. Phones: expo-image sends the sign-in header and keeps
 * the image in its disk cache, so each portrait is downloaded once per phone.
 */
export function usePortrait(heroId: number | null | undefined): ImageSource | null {
  const { session, me } = useSession();
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    if (!me || heroId == null) return;
    let live = true;
    void session.accessToken().then((t) => live && setToken(t));
    return () => {
      live = false;
    };
  }, [me, heroId, session]);

  if (!me || heroId == null || !token) return null;
  return {
    uri: `${API_URL}/v1/mlbb/portraits/${heroId}`,
    headers: { Authorization: `Bearer ${token}` },
    cacheKey: `mlbb-portrait-${heroId}`,
  };
}
