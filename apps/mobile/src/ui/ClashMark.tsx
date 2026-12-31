import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { themeName } from '@/src/theme/tokens';

/**
 * The Arena mark, "Clash" (user decision 2026-12-12): two swords crossed, an amber spark where they
 * meet. Drawn in a 100×100 box; the app icon, the splash and the header use the same geometry.
 * The two blades are two players; amber is the win (PLAN.md 9.1).
 */

/** Each sword is drawn point-up around (0,0) and placed with this transform. */
export const SWORD_LEFT = 'translate(50 50) rotate(45) translate(0 6)';
export const SWORD_RIGHT = 'translate(50 50) rotate(-45) translate(0 6)';
/** Where each hand holds its sword (the grip), in the 100 box: the swing pivots here. */
export const GRIP_LEFT = { x: 25.96, y: 74.04 };
export const GRIP_RIGHT = { x: 74.04, y: 74.04 };

export const clashColors = {
  amberTop: '#FCD34D',
  amber: '#FBBF24',
  amberDeep: '#F59E0B',
  steelTop: '#FFFFFF',
  steelBottom: '#C9CED6',
  light: '#F9FAFB',
  lightGrip: '#D1D5DB',
  darkTop: '#A3ABB8',
  darkBottom: '#7A8392',
  dark: '#9CA3AF',
  darkGrip: '#6B7280',
} as const;

/** The same swords on a light page: dark steel in front, grey behind (white steel vanished on it). */
const inkColors = {
  ...clashColors,
  steelTop: '#4B5563',
  steelBottom: '#111827',
  light: '#111827',
  lightGrip: '#374151',
  darkTop: '#A3ABB8',
  darkBottom: '#7A8392',
} as const;

function Sword({ side, id, ink }: { side: 'left' | 'right'; id: string; ink?: boolean }) {
  const left = side === 'left';
  const c = ink ? inkColors : clashColors;
  return (
    <>
      <Defs>
        <LinearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={left ? c.steelTop : c.darkTop} />
          <Stop offset="1" stopColor={left ? c.steelBottom : c.darkBottom} />
        </LinearGradient>
      </Defs>
      <G transform={left ? SWORD_LEFT : SWORD_RIGHT}>
        <Path d="M0 -46 L3.4 -37 L3.4 18 L-3.4 18 L-3.4 -37 Z" fill={`url(#${id}b)`} />
        <Path d="M0 -35 L0 14" stroke={ink && left ? '#FFFFFF' : '#111827'} strokeOpacity={0.18} strokeWidth={1.2} strokeLinecap="round" />
        <Rect x={-11} y={18} width={22} height={5} rx={2.5} fill={left ? c.light : c.dark} />
        <Rect x={-2.4} y={23} width={4.8} height={10} rx={1.2} fill={left ? c.lightGrip : c.darkGrip} />
        <Circle cx={0} cy={36} r={3.8} fill={left ? c.light : c.dark} />
      </G>
    </>
  );
}

/** One sword on its own (for animating each separately). */
export function SwordSvg({ side, size }: { side: 'left' | 'right'; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Sword side={side} id={`s${side}`} />
    </Svg>
  );
}

/** The four-point spark, centred in the 100 box, with or without its glow. */
export function SparkSvg({ size, glow = true }: { size: number; glow?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={clashColors.amberTop} />
          <Stop offset="1" stopColor={clashColors.amberDeep} />
        </LinearGradient>
        <RadialGradient id="sparkGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={clashColors.amber} stopOpacity={0.55} />
          <Stop offset="1" stopColor={clashColors.amber} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {glow && <Circle cx={50} cy={50} r={22} fill="url(#sparkGlow)" />}
      <Path d="M50 35 L53.5 46.5 L65 50 L53.5 53.5 L50 65 L46.5 53.5 L35 50 L46.5 46.5 Z" fill="url(#sparkFill)" />
    </Svg>
  );
}

/** The whole mark, still (header, sign-in, welcome). `ink`: on a light page, which is the light theme's. */
export function ClashMark({ size = 24, glow = true, onDark, ink = themeName === 'light' && !onDark }: { size?: number; glow?: boolean; /** On something dark whatever the theme. */ onDark?: boolean; ink?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Arena">
      <Defs>
        <LinearGradient id="markSpark" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={clashColors.amberTop} />
          <Stop offset="1" stopColor={clashColors.amberDeep} />
        </LinearGradient>
        <RadialGradient id="markGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={clashColors.amber} stopOpacity={0.55} />
          <Stop offset="1" stopColor={clashColors.amber} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {glow && <Circle cx={50} cy={50} r={22} fill="url(#markGlow)" />}
      <Sword side="right" id="mr" ink={ink} />
      <Sword side="left" id="ml" ink={ink} />
      <Path d="M50 35 L53.5 46.5 L65 50 L53.5 53.5 L50 65 L46.5 53.5 L35 50 L46.5 46.5 Z" fill="url(#markSpark)" />
    </Svg>
  );
}
