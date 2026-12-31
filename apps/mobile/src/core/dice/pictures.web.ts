import { Asset } from 'expo-asset';
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import * as THREE from 'three';

import type { DicePictures, ModelPictures } from '@/src/core/dice/engine';
import { COLOUR, MODEL_COLOUR, MODEL_FILES, PICTURE_FILES } from '@/src/core/dice/files';

const NAMES = Object.keys(PICTURE_FILES) as (keyof DicePictures)[];
const waiting = new Map<number, Promise<HTMLImageElement>>();
/** A picture, fetched and unpacked off the page's own thread, once. */
const image = (file: number): Promise<HTMLImageElement> => {
  let one = waiting.get(file);
  if (!one) {
    one = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => { (img.decode ? img.decode() : Promise.resolve()).then(() => resolve(img), () => resolve(img)); };
      img.onerror = () => { waiting.delete(file); reject(new Error('A dice picture did not load')); };
      img.src = Asset.fromModule(file).uri;
    });
    waiting.set(file, one);
  }
  return one;
};

/** Has the pictures fetched and unpacked ahead of time, so opening the dice has nothing to wait for. */
export async function fetchPictures(): Promise<void> {
  await Promise.all(NAMES.map((name) => image(PICTURE_FILES[name])));
}

/** A picture as a three.js texture. */
async function texture(renderer: THREE.WebGLRenderer, file: number, colour: boolean): Promise<THREE.Texture> {
  const t = new THREE.Texture(await image(file));
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.needsUpdate = true;
  return t;
}

/** The dice's pictures on the web, as three.js textures (the Android app has pictures.ts). */
export async function loadPictures(_gl: ExpoWebGLRenderingContext, renderer: THREE.WebGLRenderer): Promise<DicePictures> {
  const pictures = {} as DicePictures;
  await Promise.all(NAMES.map(async (name) => { pictures[name] = await texture(renderer, PICTURE_FILES[name], COLOUR[name]); }));
  return pictures;
}

/** The Blender die's pictures, the same way, when that die is asked for. */
export async function loadModelPictures(_gl: ExpoWebGLRenderingContext, renderer: THREE.WebGLRenderer): Promise<ModelPictures> {
  const pictures = {} as ModelPictures;
  await Promise.all((Object.keys(MODEL_FILES) as (keyof ModelPictures)[]).map(async (name) => { pictures[name] = await texture(renderer, MODEL_FILES[name], MODEL_COLOUR[name]); }));
  return pictures;
}
