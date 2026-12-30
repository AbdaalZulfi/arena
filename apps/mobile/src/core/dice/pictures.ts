import { Asset } from 'expo-asset';
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import * as THREE from 'three';

import type { DicePictures, Mark, Surface } from '@/src/core/dice/engine';
import { COLOUR, EDGE_FILE, MARK_FILES, TABLE_FILE } from '@/src/core/dice/files';

/**
 * The dice's pictures, put on the phone's graphics chip (the web has pictures.web.ts). three.js loads
 * pictures through a browser's image element, which a phone doesn't have; expo-gl can take a picture
 * file straight from the app's files instead. So each is uploaded here by hand and three.js is handed the
 * finished texture.
 */
export async function loadPictures(gl: ExpoWebGLRenderingContext, renderer: THREE.WebGLRenderer): Promise<DicePictures> {
  const onChip = new WeakMap<THREE.Texture, WebGLTexture>();
  const adopt = (handle: WebGLTexture, width: number, height: number, colour: boolean, repeat: boolean): THREE.Texture => {
    const t = new THREE.Texture();
    // three.js only reads the size from here; the pixels are already on the chip.
    t.image = { width, height };
    t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const known = renderer.properties.get(t) as { __webglTexture?: WebGLTexture; __webglInit?: boolean };
    known.__webglTexture = handle; known.__webglInit = true;
    onChip.set(t, handle);
    return t;
  };
  const upload = async (file: number, colour: boolean, repeat: boolean): Promise<THREE.Texture> => {
    const asset = Asset.fromModule(file);
    await asset.downloadAsync();
    const handle = gl.createTexture();
    if (!handle) throw new Error('No room on the graphics chip for the dice');
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.bindTexture(gl.TEXTURE_2D, handle);
    // A picture file starts at its top row and the chip counts rows from the bottom, so it goes up flipped,
    // as a browser's loader does. Without this every mark is drawn upside down.
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, colour ? gl.SRGB8_ALPHA8 : gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, asset as unknown as TexImageSource);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return adopt(handle, asset.width ?? 512, asset.height ?? 512, colour, repeat);
  };
  const marks = {} as Record<Mark, Record<Surface, THREE.Texture>>;
  for (const mark of Object.keys(MARK_FILES) as Mark[]) {
    const set = {} as Record<Surface, THREE.Texture>;
    for (const surface of Object.keys(MARK_FILES[mark]) as Surface[]) set[surface] = await upload(MARK_FILES[mark][surface], COLOUR[surface], false);
    marks[mark] = set;
  }
  return {
    marks,
    edge: await upload(EDGE_FILE, true, true),
    table: await upload(TABLE_FILE, true, false),
    // Another handle on the same picture on the chip.
    fork: (picture) => {
      const image = picture.image as { width: number; height: number };
      return adopt(onChip.get(picture)!, image.width, image.height, picture.colorSpace === THREE.SRGBColorSpace, picture.wrapS === THREE.RepeatWrapping);
    },
  };
}
