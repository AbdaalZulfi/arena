import {
  CircleDot,
  Crosshair,
  HeartPlus,
  Shield,
  Slice,
  Swords,
  WandSparkles,
  type LucideIcon,
} from 'lucide-react-native';

/** Wheel role icon names (stored on each role, PLAN.md 9.2) to lucide components. */
const icons: Record<string, LucideIcon> = {
  swords: Swords,
  shield: Shield,
  slice: Slice,
  'wand-sparkles': WandSparkles,
  crosshair: Crosshair,
  'heart-plus': HeartPlus,
  'circle-dot': CircleDot,
};

export function roleIcon(name: string | null | undefined): LucideIcon {
  return (name && icons[name]) || CircleDot;
}

/** Extra roles without a colour get one from this palette by a stable hash of their name. */
const extraFills = ['#0F7C84', '#A33E6E', '#4B6B8A', '#6B7F2A', '#B5523B', '#3E7CB1'];

export function roleFill(name: string, color: string | null | undefined): string {
  if (color) return color;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return extraFills[h % extraFills.length]!;
}
