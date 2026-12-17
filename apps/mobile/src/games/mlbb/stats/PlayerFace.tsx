import { Face } from '@/src/core/faces/Face';

export { initialsOf } from '@/src/core/faces/Face';

/**
 * A player's face in MLBB screens (PLAN.md 9.3d, user decision 2026-12-17): their own photo, else their
 * initials, in the frame of the title they wear. No hero faces any more.
 */
export function PlayerFace({ userId, name, size, crowned }: { userId: number; name: string; size: number; crowned?: boolean }) {
  return <Face userId={userId} name={name} size={size} crowned={crowned} />;
}
