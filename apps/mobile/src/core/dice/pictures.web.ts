import { Asset } from 'expo-asset';
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import * as THREE from 'three';

import type { DicePictures } from '@/src/core/dice/engine';
import { COLOUR, PICTURE_FILES } from '@/src/core/dice/files';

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

/** The dice's pictures on the web, as three.js textures (the Android app has pictures.ts). */
export async function loadPictures(_gl: ExpoWebGLRenderingContext, renderer: THREE.WebGLRenderer): Promise<DicePictures> {
  const sharp = renderer.capabilities.getMaxAnisotropy(), pictures = {} as DicePictures;
  await Promise.all(NAMES.map(async (name) => {
    const t = new THREE.Texture(await image(PICTURE_FILES[name]));
    t.colorSpace = COLOUR[name] ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = sharp;
    t.needsUpdate = true;
    pictures[name] = t;
  }));
  return pictures;
}
