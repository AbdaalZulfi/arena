import { Asset } from 'expo-asset';
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import * as THREE from 'three';

import type { DicePictures, Mark, Surface } from '@/src/core/dice/engine';
import { COLOUR, EDGE_FILE, MARK_FILES, TABLE_FILE } from '@/src/core/dice/files';

/** The dice's pictures on the web, loaded the way three.js loads any picture (the Android app has pictures.ts). */
export async function loadPictures(_gl: ExpoWebGLRenderingContext, renderer: THREE.WebGLRenderer): Promise<DicePictures> {
  const loader = new THREE.TextureLoader(), sharp = renderer.capabilities.getMaxAnisotropy();
  const load = async (file: number, colour: boolean, repeat: boolean): Promise<THREE.Texture> => {
    const t = await loader.loadAsync(Asset.fromModule(file).uri);
    t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = sharp;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const marks = {} as Record<Mark, Record<Surface, THREE.Texture>>;
  await Promise.all((Object.keys(MARK_FILES) as Mark[]).map(async (mark) => {
    const set = {} as Record<Surface, THREE.Texture>;
    await Promise.all((Object.keys(MARK_FILES[mark]) as Surface[]).map(async (surface) => { set[surface] = await load(MARK_FILES[mark][surface], COLOUR[surface], false); }));
    marks[mark] = set;
  }));
  return {
    marks,
    edge: await load(EDGE_FILE, true, true),
    table: await load(TABLE_FILE, true, false),
    fork: (picture) => { const copy = picture.clone(); copy.needsUpdate = true; return copy; },
  };
}
