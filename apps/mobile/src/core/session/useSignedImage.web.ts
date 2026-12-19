import type { ImageSource } from 'expo-image';
import { useEffect, useState } from 'react';

import { API_URL } from '@/src/core/config';
import { useSession } from '@/src/core/session/SessionProvider';

/** One fetch per picture per page load: object URLs, shared by every place that shows it. */
const loaded = new Map<string, Promise<string | null>>();

/**
 * Web version of useSignedImage: browsers can't add a sign-in header to an <img>, so the picture is
 * fetched with the sign-in header and shown from a blob URL. A fetch that failed is tried again next time.
 */
export function useSignedImage(path: string | null, cacheKey: string): ImageSource | null {
  const { session, me } = useSession();
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    if (!me || path == null) {
      setUri(null);
      return;
    }
    let live = true;
    let pending = loaded.get(cacheKey);
    if (!pending) {
      pending = session
        .accessToken()
        .then((token) => (token ? fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } }) : null))
        .then((response) => (response?.ok ? response.blob() : null))
        .then((blob) => (blob ? URL.createObjectURL(blob) : null))
        .catch(() => null);
      loaded.set(cacheKey, pending);
      void pending.then((u) => {
        if (u === null) loaded.delete(cacheKey);
      });
    }
    void pending.then((u) => live && setUri(u));
    return () => {
      live = false;
    };
  }, [me, path, cacheKey, session]);

  return uri ? { uri } : null;
}
