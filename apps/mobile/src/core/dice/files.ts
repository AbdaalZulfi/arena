import type { DicePictures, ModelPictures } from '@/src/core/dice/engine';

/**
 * The dice's baked pictures and sounds (made by tools/dice; `node bake.mjs` there writes assets/dice). Each
 * picture but the table's two (its stone, and the ring engraved in it) is a sheet of tiles: the four marks
 * and the edge wear.
 */
export const PICTURE_FILES: Record<keyof DicePictures, number> = {
  faces: require('@/assets/dice/faces.jpg'),
  glow: require('@/assets/dice/glow.jpg'),
  halo: require('@/assets/dice/halo.jpg'),
  depth: require('@/assets/dice/depth.jpg'),
  rough: require('@/assets/dice/rough.jpg'),
  table: require('@/assets/dice/table.jpg'),
  ring: require('@/assets/dice/ring.jpg'),
  icons: require('@/assets/dice/icons.png'),
  letters: require('@/assets/dice/letters.png'),
};
/** Which pictures are colour (the rest are measurements: how deep, how rough). */
export const COLOUR: Record<keyof DicePictures, boolean> = { faces: true, glow: true, halo: true, depth: false, rough: false, table: true, ring: false, icons: false, letters: false };

/** The Blender die's own pictures (tools/dice/model.mjs), fetched only when that die is asked for. */
export const MODEL_FILES: Record<keyof ModelPictures, number> = {
  colour: require('@/assets/dice/die-colour.jpg'),
  normal: require('@/assets/dice/die-normal.png'),
  orm: require('@/assets/dice/die-orm.png'),
};
export const MODEL_COLOUR: Record<keyof ModelPictures, boolean> = { colour: true, normal: false, orm: false };

export const SOUND_FILES = {
  toss: require('@/assets/dice/toss.wav') as number,
  knock: require('@/assets/dice/knock.wav') as number,
  down: require('@/assets/dice/down.wav') as number,
  ticks: [require('@/assets/dice/tick1.wav') as number, require('@/assets/dice/tick2.wav') as number, require('@/assets/dice/tick3.wav') as number],
  total: require('@/assets/dice/total.wav') as number,
  lucky: require('@/assets/dice/lucky.wav') as number,
  dud: require('@/assets/dice/dud.wav') as number,
};
