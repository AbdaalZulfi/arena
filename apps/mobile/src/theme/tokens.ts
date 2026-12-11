/**
 * "Scorecard" design tokens (PLAN.md 9). Dark first; every value is semantic, so a light theme
 * later only swaps the values.
 */
export const colors = {
  bg: '#111827',
  surface: '#1F2937',
  surfaceRaised: '#2A3443',
  border: '#374151',
  track: '#4B5563',
  text: '#F9FAFB',
  textMuted: '#9CA3AF',
  placeholder: '#8B95A5',
  accent: '#F9FAFB',
  onAccent: '#111827',
  winner: '#FBBF24',
  winnerTint: 'rgba(251,191,36,0.12)',
  winnerEdge: '#F59E0B',
  danger: '#F87171',
  ok: '#34D399',
  scrim: 'rgba(0,0,0,0.6)',
} as const;

/** Schibsted Grotesk, one family per weight (Android ignores fontWeight for custom fonts). */
export const fonts = {
  regular: 'SchibstedGrotesk_400Regular',
  medium: 'SchibstedGrotesk_500Medium',
  bold: 'SchibstedGrotesk_700Bold',
  extraBold: 'SchibstedGrotesk_800ExtraBold',
} as const;

/** Type scale 28 / 22 / 17 / 15 / 13 / 12 (PLAN.md 9.1). */
export const type = {
  title: { fontFamily: fonts.extraBold, fontSize: 28, lineHeight: 34 },
  heading: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28 },
  subheading: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  label: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  small: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
} as const;

/** Tight corners (user decision 2026-12-11: "a bit less round"): 4 for controls, 6 for cards and sheets. */
export const radius = {
  control: 4,
  surface: 6,
  full: 999,
} as const;

/** 4pt grid; 20px screen edges; 24-28px between sections; 44px touch targets. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  edge: 20,
  section: 24,
  touch: 44,
} as const;

export const iconSize = { sm: 18, md: 20, lg: 24 } as const;
export const iconStroke = 1.75;

/**
 * Chart series (PLAN.md 9.3), assigned by league member order, marks only (text keeps text colours).
 * Blue, orange, aqua, violet, green, magenta: validated on the dark card (#1F2937) for lightness,
 * contrast and colour-blind separation of neighbours; the first three also pass every pair. No yellow:
 * amber means wins. A 7th+ player is drawn grey.
 */
export const series = ['#338CED', '#E76624', '#00A888', '#9887EF', '#0AAC23', '#E24D8B'] as const;

/** A role's text/icon colour on dark surfaces: its fill mixed 35% toward white (PLAN.md 9.2). */
export function roleLine(fill: string): string {
  const n = parseInt(fill.replace('#', ''), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * 0.35);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0').toUpperCase()}`;
}
