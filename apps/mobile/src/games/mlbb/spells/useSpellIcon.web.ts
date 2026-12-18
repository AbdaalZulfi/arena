import type { ImageSource } from 'expo-image';
import { useEffect, useState } from 'react';

import { useSession } from '@/src/core/session/SessionProvider';

/** One fetch per spell per page load: object URLs of the icons, shared by every place that shows one. */
const loaded = new Map<string, Promise<string | null>>();

/**
 * Web version of useSpellIcon: browsers can't add a sign-in header to an <img>, so the icon is fetched
 * through the signed-in client and shown from a blob URL (as usePortrait.web does).
 */
export function useSpellIcon(name: string | null | undefined): ImageSource | null {
  const { session, me } = useSession();
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    if (!me || !name) {
      setUri(null);
      return;
    }
    let live = true;
    let pending = loaded.get(name);
    if (!pending) {
      pending = session.client
        .GET('/v1/mlbb/spell-icons/{name}', { params: { path: { name } }, parseAs: 'blob' })
        .then(({ data, response }) => (response.ok && data ? URL.createObjectURL(data as unknown as Blob) : null))
        .catch(() => null);
      loaded.set(name, pending);
    }
    void pending.then((u) => live && setUri(u));
    return () => {
      live = false;
    };
  }, [me, name, session]);

  return uri ? { uri } : null;
}
