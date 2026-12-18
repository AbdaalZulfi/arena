import type { ImageSource } from 'expo-image';
import { useEffect, useState } from 'react';

import { API_URL } from '@/src/core/config';
import { useSession } from '@/src/core/session/SessionProvider';

/**
 * A picture our API serves to signed-in users only (a hero's portrait, a battle spell's icon): null for
 * guests, and while there's no path. Phones: expo-image sends the sign-in header and keeps the picture in
 * its disk cache under `cacheKey`, so each is downloaded once per phone.
 */
export function useSignedImage(path: string | null, cacheKey: string): ImageSource | null {
  const { session, me } = useSession();
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    if (!me || path == null) return;
    let live = true;
    void session.accessToken().then((t) => live && setToken(t));
    return () => {
      live = false;
    };
  }, [me, path, session]);

  if (!me || path == null || !token) return null;
  return { uri: `${API_URL}${path}`, headers: { Authorization: `Bearer ${token}` }, cacheKey };
}
