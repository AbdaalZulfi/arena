import { Image } from 'expo-image';

import { themeName } from '@/src/theme/tokens';

/** How hard a tag is to get, hardest first. */
export const RARITIES = ['mythic', 'legendary', 'epic', 'rare', 'common'] as const;
export type Rarity = (typeof RARITIES)[number];

const day = themeName === 'light';
/** The colour a rarity is written in. */
export const INK: Record<Rarity, string> = {
  mythic: day ? '#BE123C' : '#FB6478',
  legendary: day ? '#B45309' : '#FBBF24',
  epic: day ? '#7E22CE' : '#C084FC',
  rare: day ? '#1D4ED8' : '#60A5FA',
  common: day ? '#047857' : '#4ADE9A',
};

/** Each tag's emblem, made in Blender: its own object on its rarity's crest. */
export const EMBLEMS: Record<string, number> = {
  immortal: require('@/assets/tags/immortal.webp') as number,
  godlike: require('@/assets/tags/godlike.webp') as number,
  emperor: require('@/assets/tags/emperor.webp') as number,
  dynasty: require('@/assets/tags/dynasty.webp') as number,
  unstoppable: require('@/assets/tags/unstoppable.webp') as number,
  collector: require('@/assets/tags/collector.webp') as number,
  savage: require('@/assets/tags/savage.webp') as number,
  flawless: require('@/assets/tags/flawless.webp') as number,
  tyrant: require('@/assets/tags/tyrant.webp') as number,
  master: require('@/assets/tags/master.webp') as number,
  blazing: require('@/assets/tags/blazing.webp') as number,
  clutch: require('@/assets/tags/clutch.webp') as number,
  hoarder: require('@/assets/tags/hoarder.webp') as number,
  hunter: require('@/assets/tags/hunter.webp') as number,
  comeback: require('@/assets/tags/comeback.webp') as number,
  spoiler: require('@/assets/tags/spoiler.webp') as number,
  thief: require('@/assets/tags/thief.webp') as number,
  cursed: require('@/assets/tags/cursed.webp') as number,
  reaper: require('@/assets/tags/reaper.webp') as number,
  conqueror: require('@/assets/tags/conqueror.webp') as number,
  warlord: require('@/assets/tags/warlord.webp') as number,
  kingslayer: require('@/assets/tags/kingslayer.webp') as number,
  guardian: require('@/assets/tags/guardian.webp') as number,
  phantom: require('@/assets/tags/phantom.webp') as number,
  duelist: require('@/assets/tags/duelist.webp') as number,
  specialist: require('@/assets/tags/specialist.webp') as number,
  explorer: require('@/assets/tags/explorer.webp') as number,
  firstblood: require('@/assets/tags/firstblood.webp') as number,
  victor: require('@/assets/tags/victor.webp') as number,
  heartbroken: require('@/assets/tags/heartbroken.webp') as number,
};

export function Emblem({ tag, size }: { tag: string; size: number }) {
  return <Image source={EMBLEMS[tag]} contentFit="contain" style={{ width: size, height: size }} accessible={false} />;
}
