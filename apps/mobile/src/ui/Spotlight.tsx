import { Image } from 'react-native';

import { themeName } from '@/src/theme/tokens';

/**
 * Soft spotlights and sparkles, see-through and without an edge, each in the theme's own tone: never a
 * picture behind things, only the page (owner 2027-01-02: "right now it clearly looks like an image").
 * Behind the coin towers on Stats and your face on the profile. Centred, as high as `height`; twice as wide
 * as a phone, so a big screen sees more of it at the same size.
 */
const LIGHT = require('@/assets/stats/light.webp') as number;
const SPARKLES = require('@/assets/stats/sparkles.webp') as number;
const day = themeName === 'light';
const LAYERS = [
  { source: LIGHT, tone: day ? '#AFC3E8' : '#8FB0EE' },
  { source: SPARKLES, tone: day ? '#7F97C6' : '#DCE7FF' },
];

/** The light's own size. */
export const LIGHT_W = 780;
const LIGHT_H = 440;

export function Spotlight({ width, height }: { width: number; height: number }) {
  const w = (height / LIGHT_H) * LIGHT_W;
  return LAYERS.map((x) => (
    <Image key={x.tone} source={x.source} fadeDuration={0} tintColor={x.tone} style={{ position: 'absolute', top: 0, width: w, height, left: (width - w) / 2 }} />
  ));
}
