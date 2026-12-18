import type { ImageSource } from 'expo-image';

import { useSignedImage } from '@/src/core/session/useSignedImage';

/**
 * A hero's portrait from our API (PLAN.md 10), for signed-in users only; null for guests or heroes
 * without one, so the tile shows initials.
 */
export function usePortrait(heroId: number | null | undefined): ImageSource | null {
  return useSignedImage(heroId == null ? null : `/v1/mlbb/portraits/${heroId}`, `mlbb-portrait-${heroId}`);
}
