/** Design tokens from PLAN.md section 9. Dark only. */
export const colors = {
  bg: '#080B18',
  surface1: '#11162E',
  surface2: '#182042',
  line: '#2A3366',
  ink: '#EEF1FF',
  mute: '#96A0CC',
  gold: '#F0BD4F',
  goldGradient: ['#FFD77A', '#E8A925'] as const,
  goldInk: '#1D1405',
  goldBg: '#2B2310',
  ok: '#5FE0A0',
  bad: '#FF6F86',
  loss: '#3A4270',
} as const;

export const radius = {
  control: 10,
  card: 14,
  chip: 999,
} as const;

export const minTouch = 44;
