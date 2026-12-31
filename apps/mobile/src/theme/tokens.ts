import { resolveTheme, storedAppearance, type ThemeName } from '@/src/theme/appearance';

/**
 * "Scorecard" design tokens (PLAN.md 9). Dark first; every value is semantic, so the light theme
 * only swaps the values (palettes.light).
 */
const dark = {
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
  /** Not started yet (the dot of a match still being picked for). Yellow, not the winner's amber. */
  pending: '#FDE047',
  scrim: 'rgba(0,0,0,0.6)',
  /** A see-through strip over a portrait (kill counts) and the text on it. */
  overlay: 'rgba(17,24,39,0.72)',
  onOverlay: '#F9FAFB',
  /** The toggle's knob when off. */
  knobOff: '#F9FAFB',
  /** Icons and text on a role colour or another strong fill (the wheel, role badges). */
  onColor: '#FFFFFF',
} as const;

/**
 * The light theme (concept, 2026-12-12): the same roles with lighter values. Cards are white on a
 * soft grey page, "raised" things (inputs, chips, empty slots) are a step darker than the card, and
 * text is near-black. Amber stays the only accent, but text-weight amber is the deeper #B45309 (5:1 on
 * white; bright amber is unreadable as text there), with bright amber kept for rings, edges and the
 * podium's top face. Danger and OK darken the same way. Chart series are unchanged: validated on white.
 */
const light = {
  bg: '#F3F4F6',
  surface: '#FFFFFF',
  surfaceRaised: '#ECEEF2',
  border: '#E1E4E9',
  track: '#C5CAD3',
  text: '#111827',
  textMuted: '#5B6472',
  placeholder: '#8A93A2',
  accent: '#111827',
  onAccent: '#FFFFFF',
  winner: '#B45309',
  winnerTint: 'rgba(245,158,11,0.14)',
  winnerEdge: '#F59E0B',
  danger: '#DC2626',
  ok: '#047857',
  pending: '#CA8A04',
  scrim: 'rgba(17,24,39,0.38)',
  overlay: 'rgba(255,255,255,0.84)',
  onOverlay: '#111827',
  knobOff: '#FFFFFF',
  /** Icons and text on a role colour or another strong fill (the wheel, role badges). */
  onColor: '#FFFFFF',
} as const;

/**
 * Which palette the app uses, fixed for the run: the Appearance setting (System by default), read
 * before any style is created. Changing it restarts the app (src/theme/appearance.ts).
 */
export const themeName: ThemeName = resolveTheme(storedAppearance());

export const colors: { readonly [K in keyof typeof dark]: string } = themeName === 'light' ? light : dark;
export const palettes = { dark, light } as const;

/**
 * Pulp Display (user decision 2026-12-12; replaces Schibsted Grotesk), one family per weight
 * (Android ignores fontWeight for custom fonts). "bold" is its Semi Bold and "extraBold" its Bold:
 * Pulp runs heavy, so this keeps the old visual weights.
 */
export const fonts = {
  regular: 'PulpDisplay-Regular',
  medium: 'PulpDisplay-Medium',
  bold: 'PulpDisplay-SemiBold',
  extraBold: 'PulpDisplay-Bold',
  /** Bebas Neue, only for the ARENA wordmark on the launch (user pick 2026-12-12; open licence). */
  display: 'BebasNeue_400Regular',
  /** Figtree, only for the words on a power card (owner pick 2026-12-31: "smooth"; open licence). */
  card: 'Figtree_400Regular',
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
  /** The tournament's fight cards (user decision 2026-12-16: less round than 14). */
  card: 8,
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

/**
 * A role's text/icon colour on the page (PLAN.md 9.2): on dark, its fill mixed 35% toward white; on
 * light, 25% toward black, so it reads on white cards.
 */
export function roleLine(fill: string): string {
  const n = parseInt(fill.replace('#', ''), 16);
  let rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  if (themeName === 'light') {
    rgb = rgb.map((c) => Math.round(c * 0.75));
    // A bright fill (the game's own cyan, gold, green) is still too pale on a white card: darker until it reads.
    for (let i = 0; i < 12 && luminance(rgb) > 0.2; i++) rgb = rgb.map((c) => Math.round(c * 0.9));
  } else {
    rgb = rgb.map((c) => Math.round(c + (255 - c) * 0.35));
  }
  return `#${((rgb[0]! << 16) | (rgb[1]! << 8) | rgb[2]!).toString(16).padStart(6, '0').toUpperCase()}`;
}

/** How light a colour is, 0 (black) to 1 (white), as contrast is measured. */
function luminance(rgb: readonly number[]): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(rgb[0]!) + 0.7152 * lin(rgb[1]!) + 0.0722 * lin(rgb[2]!);
}

/**
 * Icons and text on a fill (a role's colour): black on a light fill, white on a dark one, whichever
 * stands out more (owner 2026-12-30: the roles took the game's own bright colours, where white is lost).
 */
export function onFill(fill: string): string {
  const n = parseInt(fill.replace('#', ''), 16);
  if (Number.isNaN(n)) return '#FFFFFF';
  return luminance([(n >> 16) & 255, (n >> 8) & 255, n & 255]) > 0.179 ? '#000000' : '#FFFFFF';
}
