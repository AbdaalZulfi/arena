import type { ImageSource } from 'expo-image';
import { useEffect, useState } from 'react';

import { useSession } from '@/src/core/session/SessionProvider';

/** One fetch per hero per page load: object URLs of the portraits, shared by every tile. */
const loaded = new Map<number, Promise<string | null>>();

/**
 * Web (dev preview) version of usePortrait: browsers can't add a sign-in header to an <img>, so
 * the portrait is fetched through the signed-in client and shown from a blob URL.
 */
export function usePortrait(heroId: number | null | undefined): ImageSource | null {
  const { session, me } = useSession();
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    if (!me || heroId == null) {
      setUri(null);
      return;
    }
    let live = true;
    let pending = loaded.get(heroId);
    if (!pending) {
      pending = session.client
        .GET('/v1/mlbb/portraits/{heroId}', { params: { path: { heroId } }, parseAs: 'blob' })
        .then(({ data, response }) => (response.ok && data ? URL.createObjectURL(data as unknown as Blob) : null))
        .catch(() => null);
      loaded.set(heroId, pending);
    }
    void pending.then((u) => live && setUri(u));
    return () => {
      live = false;
    };
  }, [me, heroId, session]);

  return uri ? { uri } : null;
}
