import { useEffect, useState } from 'react';

import { useSession } from '@/src/core/session/SessionProvider';

/** One fetch per hero per app run, shared by every view (not in the saved query cache: pictures). */
const loaded = new Map<number, Promise<string | null>>();

const asDataUri = (blob: Blob) =>
  new Promise<string | null>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });

/**
 * A hero's 500 px painting (user decision 2026-12-17) as image data, for signed-in users; null for
 * guests, heroes without one, or while it loads. Fetched through the signed-in client and handed over as
 * data, so the drawings that cut it along the role's diagonal and fade its edges (react-native-svg) need
 * no sign-in header of their own, on phones as on the web.
 */
export function useArt(heroId: number | null | undefined): string | null {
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
        .GET('/v1/mlbb/portraits/{heroId}/art', { params: { path: { heroId } }, parseAs: 'blob' })
        .then(({ data, response }) => (response.ok && data ? asDataUri(data as unknown as Blob) : null))
        .catch(() => null);
      loaded.set(heroId, pending);
      // A failed fetch may succeed later (offline, signed out): don't keep the failure.
      void pending.then((u) => u === null && loaded.delete(heroId));
    }
    void pending.then((u) => live && setUri(u));
    return () => {
      live = false;
    };
  }, [me, heroId, session]);

  return uri;
}
