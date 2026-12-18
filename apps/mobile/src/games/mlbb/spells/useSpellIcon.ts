import type { ImageSource } from 'expo-image';

import { useSignedImage } from '@/src/core/session/useSignedImage';

/** A battle spell's icon from our API (owner 2026-12-18), for signed-in users only, like a hero's portrait. */
export function useSpellIcon(name: string | null | undefined): ImageSource | null {
  return useSignedImage(name ? `/v1/mlbb/spell-icons/${encodeURIComponent(name)}` : null, `mlbb-spell-${name}`);
}
