import type { Mark, Surface } from '@/src/core/dice/engine';

/** The dice's baked pictures and sounds (made by tools/dice; `node bake.mjs` there writes assets/dice). */
export const MARK_FILES: Record<Mark, Record<Surface, number>> = {
  skull: { glow: require('@/assets/dice/skull-glow.jpg'), halo: require('@/assets/dice/skull-halo.jpg'), face: require('@/assets/dice/skull-face.jpg'), depth: require('@/assets/dice/skull-depth.jpg'), rough: require('@/assets/dice/skull-rough.jpg') },
  three: { glow: require('@/assets/dice/three-glow.jpg'), halo: require('@/assets/dice/three-halo.jpg'), face: require('@/assets/dice/three-face.jpg'), depth: require('@/assets/dice/three-depth.jpg'), rough: require('@/assets/dice/three-rough.jpg') },
  four: { glow: require('@/assets/dice/four-glow.jpg'), halo: require('@/assets/dice/four-halo.jpg'), face: require('@/assets/dice/four-face.jpg'), depth: require('@/assets/dice/four-depth.jpg'), rough: require('@/assets/dice/four-rough.jpg') },
  swords: { glow: require('@/assets/dice/swords-glow.jpg'), halo: require('@/assets/dice/swords-halo.jpg'), face: require('@/assets/dice/swords-face.jpg'), depth: require('@/assets/dice/swords-depth.jpg'), rough: require('@/assets/dice/swords-rough.jpg') },
};
export const EDGE_FILE: number = require('@/assets/dice/edge.jpg');
export const TABLE_FILE: number = require('@/assets/dice/table.jpg');
/** Which pictures are colour (the rest are measurements: how deep, how rough). */
export const COLOUR: Record<Surface, boolean> = { glow: true, halo: true, face: true, depth: false, rough: false };

export const SOUND_FILES = {
  toss: require('@/assets/dice/toss.wav') as number,
  knock: require('@/assets/dice/knock.wav') as number,
  down: require('@/assets/dice/down.wav') as number,
  ticks: [require('@/assets/dice/tick1.wav') as number, require('@/assets/dice/tick2.wav') as number, require('@/assets/dice/tick3.wav') as number],
  total: require('@/assets/dice/total.wav') as number,
  lucky: require('@/assets/dice/lucky.wav') as number,
  dud: require('@/assets/dice/dud.wav') as number,
};
