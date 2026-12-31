import { Asset } from 'expo-asset';
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import * as THREE from 'three';

import type { DicePictures, ModelPictures } from '@/src/core/dice/engine';
import { COLOUR, MODEL_COLOUR, MODEL_FILES, PICTURE_FILES } from '@/src/core/dice/files';

const NAMES = Object.keys(PICTURE_FILES) as (keyof DicePictures)[];

/** Has the pictures' files on the phone ahead of time, so opening the dice has nothing to fetch. */
export async function fetchPictures(): Promise<void> {
  await Asset.loadAsync(NAMES.map((name) => PICTURE_FILES[name]));
}

/**
 * The dice's pictures, put on the phone's graphics chip (the web has pictures.web.ts). three.js loads
 * pictures through a browser's image element, which a phone doesn't have; expo-gl can take a picture
 * file straight from the app's files instead. So each is uploaded here by hand and three.js is handed the
 * finished texture. expo-gl reads a picture on the app's own thread, which is why there are six sheets
 * and not a picture for every face.
 */
export async function loadPictures(gl: ExpoWebGLRenderingContext, renderer: THREE.WebGLRenderer): Promise<DicePictures> {
  const pictures = {} as DicePictures;
  for (const name of NAMES) pictures[name] = await upload(gl, renderer, PICTURE_FILES[name], COLOUR[name]);
  return pictures;
}

/** The Blender die's pictures, the same way, when that die is asked for. */
export async function loadModelPictures(gl: ExpoWebGLRenderingContext, renderer: THREE.WebGLRenderer): Promise<ModelPictures> {
  const pictures = {} as ModelPictures;
  for (const name of Object.keys(MODEL_FILES) as (keyof ModelPictures)[]) pictures[name] = await upload(gl, renderer, MODEL_FILES[name], MODEL_COLOUR[name]);
  return pictures;
}

async function upload(gl: ExpoWebGLRenderingContext, renderer: THREE.WebGLRenderer, file: number, colour: boolean): Promise<THREE.Texture> {
  const asset = Asset.fromModule(file);
  if (!asset.localUri) await asset.downloadAsync();
  const handle = gl.createTexture();
  if (!handle) throw new Error('No room on the graphics chip for the dice');
  gl.bindTexture(gl.TEXTURE_2D, handle);
  // A picture file starts at its top row and the chip counts rows from the bottom, so it goes up flipped,
  // as a browser's loader does. Without this every mark is drawn upside down.
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, colour ? gl.SRGB8_ALPHA8 : gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, asset as unknown as TexImageSource);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);
  const t = new THREE.Texture();
  // three.js only reads the size from here; the pixels are already on the chip.
  t.image = { width: asset.width ?? 512, height: asset.height ?? 512 };
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  const known = renderer.properties.get(t) as { __webglTexture?: WebGLTexture; __webglInit?: boolean };
  known.__webglTexture = handle; known.__webglInit = true;
  return t;
}
