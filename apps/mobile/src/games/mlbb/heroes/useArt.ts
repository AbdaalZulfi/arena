import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import { themeName } from '@/src/theme/tokens';

/** Which version of a painting: as it is, or with its ink printed on it (dark dots or light dots). */
export type ArtInk = 'dark' | 'light' | null;

/**
 * The paintings on the match page and its reveal (user pick "C", 2026-12-17): with their ink printed
 * on, dark dots on the light page and light ones on the dark, unless the admin picked the painting alone
 * ("painting", Settings › Admin).
 */
export function matchArtInk(artStyle: string | undefined): ArtInk {
  return artStyle === 'painting' ? null : themeName === 'light' ? 'dark' : 'light';
}

/** A hero, as far as its painting goes: artAt changes when Moonton's painting does. */
export interface ArtHero {
  id: number;
  hasArt: boolean;
  artAt?: string | null;
}

type Session = ReturnType<typeof useSession>['session'];

/** Each painting once per app run, shared by every view. */
const loaded = new Map<string, Promise<string | null>>();
const folder = Platform.OS === 'web' ? null : new Directory(Paths.cache, 'hero-art');

/** Sign-out: the paintings are for signed-in users only, so none stays on the device. */
export function forgetArt(): void {
  for (const pending of loaded.values()) void pending.then((u) => u?.startsWith('blob:') && URL.revokeObjectURL(u));
  loaded.clear();
  try {
    if (folder?.exists) folder.delete();
  } catch {
    // Gone already, or in use: the next sign-in overwrites it.
  }
}

/** How the server draws the inked paintings (InkPrint.INKED_VERSION): a new one is fetched when it changes. */
const INKED_VERSION = 2;

/** How the server frames a painting for the match page (VersusFrame.VERSION): a new one is fetched when it changes. */
const FRAME_VERSION = 1;
/** Where the middle of every face is in a framed painting, as parts of it (VersusFrame.FACE_X, FACE_Y). */
export const FACE_AT = { x: 0.5, y: 0.4 } as const;

const version = (hero: ArtHero) => (hero.artAt ? Date.parse(hero.artAt) : 0);
const variant = (ink: ArtInk, framed: boolean) =>
  framed ? `versus${ink ?? 'plain'}${FRAME_VERSION}${INKED_VERSION}` : ink ? `${ink}${INKED_VERSION}` : 'plain';

const pathOf = (framed: boolean) => (framed ? '/v1/mlbb/portraits/{heroId}/versus' as const : '/v1/mlbb/portraits/{heroId}/art' as const);
const paramsOf = (hero: ArtHero, ink: ArtInk, framed: boolean) => ({
  path: { heroId: hero.id },
  query: framed ? { ...(ink ? { ink } : {}), v: FRAME_VERSION * 100 + INKED_VERSION } : ink ? { ink, v: INKED_VERSION } : {},
});

/** JPEG, PNG or WebP by their first bytes: a saved error page is never shown as a painting. */
function isPicture(b: Uint8Array): boolean {
  return (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57);
}

/**
 * Phones keep every painting as a file, named by hero, version and ink, so after the first time it opens
 * at once with no download (user request 2026-12-17); a newer painting, or a new drawing of its ink,
 * replaces the old file.
 */
async function onPhone(hero: ArtHero, ink: ArtInk, framed: boolean, session: Session): Promise<string | null> {
  const name = `${hero.id}-${version(hero)}-${variant(ink, framed)}.img`;
  const file = new File(folder!, name);
  if (file.exists) return file.uri;
  // Through the signed-in client, so an expired sign-in is refreshed first, like every other request.
  const { data, response } = await session.client.GET(pathOf(framed), { params: paramsOf(hero, ink, framed), parseAs: 'arrayBuffer' });
  if (!response.ok || !data) return null;
  const bytes = new Uint8Array(data as unknown as ArrayBuffer);
  if (!isPicture(bytes.subarray(0, 12))) return null;
  folder!.create({ idempotent: true, intermediates: true });
  await file.write(bytes);
  // Older files of this hero and ink: an older painting, or an older drawing of its ink.
  const prefix = `${hero.id}-`;
  const kind = variant(ink, framed).replace(/\d*$/, '');
  for (const old of folder!.list()) {
    if (!(old instanceof File) || old.name === name || !old.name.startsWith(prefix)) continue;
    const tail = old.name.slice(prefix.length).split('-')[1] ?? '';
    if (tail.replace(/\d*\.img$/, '') === kind) old.delete();
  }
  return file.uri;
}

/** The web keeps it in the browser's own cache (the API sends it with 30 days of caching). */
async function onWeb(hero: ArtHero, ink: ArtInk, framed: boolean, session: Session): Promise<string | null> {
  const { data, response } = await session.client.GET(pathOf(framed), { params: paramsOf(hero, ink, framed), parseAs: 'blob' });
  return response.ok && data ? URL.createObjectURL(data as unknown as Blob) : null;
}

/**
 * A hero's 500 px painting (user decision 2026-12-17) for signed-in users, as a picture the SVG drawings
 * can cut and fade without a sign-in header of their own; null for guests, heroes without one, or while it
 * loads. ink: the version with the ink already printed on it (the match page's "C"). framed: the face in the
 * same place for every hero (FACE_AT), the painting carried on where it runs out (owner 2027-01-01).
 */
export function useArt(hero: ArtHero | null | undefined, ink: ArtInk = null, framed: boolean = false): string | null {
  const { session, me } = useSession();
  const [uri, setUri] = useState<string | null>(null);
  const key = hero?.hasArt ? `${hero.id}-${version(hero)}-${variant(ink, framed)}` : null;

  useEffect(() => {
    setUri(null);
    if (!me || !hero?.hasArt || key === null) return;
    let live = true;
    let pending = loaded.get(key);
    if (!pending) {
      const load = (i: ArtInk, f: boolean) => (folder ? onPhone(hero, i, f, session) : onWeb(hero, i, f, session)).catch(() => null);
      // A painting the server can't frame or print ink on (a WebP one) still shows: as it is.
      pending = load(ink, framed)
        .then((u) => (u === null && framed ? load(ink, false) : u))
        .then((u) => (u === null && ink !== null ? load(null, false) : u));
      loaded.set(key, pending);
      // A failed fetch may succeed later (offline, signed out): don't keep the failure.
      void pending.then((u) => u === null && loaded.delete(key));
    }
    void pending.then((u) => live && setUri(u));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, key, session]);

  return uri;
}
