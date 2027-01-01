import { CircleDot } from 'lucide-react-native';
import type { ComponentType } from 'react';

import { roleMark, type RoleMarkProps } from '@/src/ui/RoleMark';

/**
 * A role's icon by the name stored on the role (PLAN.md 9.2). Each is the mark cut into the role die (owner
 * 2027-01-01: "following one proper standard"), no longer a lucide icon; the names stayed as they were. A
 * role with none of them has a plain ringed dot.
 */
export function roleIcon(name: string | null | undefined): ComponentType<RoleMarkProps> {
  return (name && roleMark(name)) || CircleDot;
}

/** Extra roles without a colour get one from this palette by a stable hash of their name. */
const extraFills = ['#0F7C84', '#A33E6E', '#4B6B8A', '#6B7F2A', '#B5523B', '#3E7CB1'];

export function roleFill(name: string, color: string | null | undefined): string {
  if (color) return color;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return extraFills[h % extraFills.length]!;
}
