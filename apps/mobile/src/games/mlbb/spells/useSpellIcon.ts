import type { ImageSource } from 'expo-image';
import { useEffect, useState } from 'react';

import { API_URL } from '@/src/core/config';
import { useSession } from '@/src/core/session/SessionProvider';

/**
 * A battle spell's icon from our API (owner 2026-12-18), for signed-in users only, like a hero's portrait
 * (usePortrait): expo-image sends the sign-in header and keeps it on disk. null for guests.
 */
export function useSpellIcon(name: string | null | undefined): ImageSource | null {
  const { session, me } = useSession();
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    if (!me || !name) return;
    let live = true;
    void session.accessToken().then((t) => live && setToken(t));
    return () => {
      live = false;
    };
  }, [me, name, session]);

  if (!me || !name || !token) return null;
  return {
    uri: `${API_URL}/v1/mlbb/spell-icons/${encodeURIComponent(name)}`,
    headers: { Authorization: `Bearer ${token}` },
    cacheKey: `mlbb-spell-${name}`,
  };
}
