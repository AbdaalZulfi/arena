/**
 * One colour for each title, by its border's id (`FrameDto.border`, the files in public/borders): the edge of its
 * banner in the Hall of Fame (owner 2027-01-02). No two that sit next to each other in meaning look alike, and none
 * is gold: that is a winner's. A title without a border, or with a new one not listed here, gets the steel one.
 */
const HUES: Record<string, string> = {
  // The seven sins, and the one above them.
  'sin-wrath': '#F0442E', 'sin-greed': '#D97B4A', 'sin-envy': '#4ADE5B', 'sin-pride': '#8B5CF6', 'sin-lust': '#F43F7F', 'sin-gluttony': '#D4566A', 'sin-supreme': '#B91C3C',
  phoenix: '#F97316', 'phoenix-spirit': '#34D399', 'phoenix-flameshot': '#FB6A3C', 'phoenix-wings': '#DC2647', 'phoenix-shard': '#2DD4BF',
  frost: '#7DD3FC', 'frost-brawl': '#E2694F', 'frost-stand': '#A5B4FC',
  storm: '#38BDF8', 'storm-herald': '#818CF8', 'storm-underdog': '#EC4899', 'storm-shutdown': '#6B8AFD', 'storm-despair': '#7C3AED',
  wild: '#C026D3', 'wild-edict': '#EF4444',
  fortune: '#22D3EE', 'fortune-clutch': '#E879F9', 'fortune-spin': '#14B8A6',
  thorns: '#65A30D', 'thorns-vow': '#BE3A5A', 'thorns-grudge': '#A3574A', 'thorns-legend': '#9F7AEA', 'thorns-executioner': '#C81E1E',
  bulwark: '#5B9BD5', 'bulwark-belt': '#D9634B', 'bulwark-gauntlet': '#94A3B8', 'bulwark-throne': '#6D5BD0', 'bulwark-blood': '#B4233A',
  crystal: '#67E8F9', 'crystal-spell': '#A855F7', 'crystal-purify': '#86EFAC',
  scope: '#FB7185', 'scope-blade': '#8FA3C4', 'scope-keeper': '#4F8A8B',
  jester: '#F472B6', 'jester-thief': '#10B981',
};

export const borderHue = (border: string | null | undefined): string => (border && HUES[border]) || '#9CA3AF';
