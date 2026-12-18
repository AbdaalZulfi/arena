import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

import { API_URL } from '@/src/core/config';

/** A picture from the phone's library (or the browser's file picker), or null if they cancelled. */
export interface Picked {
  uri: string;
  width: number;
  height: number;
}

export async function pickPhoto(): Promise<Picked | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 1 });
  if (result.canceled || !result.assets?.[0]) return null;
  const a = result.assets[0];
  return { uri: a.uri, width: a.width, height: a.height };
}

/** The square to keep, in the picture's own pixels. */
export interface Square {
  originX: number;
  originY: number;
  side: number;
}

/** The square chosen on the picker's picture, on a picture width × height: whole pixels, never past an edge. */
export function cropIn(width: number, height: number, picked: Picked, square: Square) {
  const side = Math.max(1, Math.min(width, height, Math.floor(Math.min((square.side / picked.width) * width, (square.side / picked.height) * height))));
  const at = (origin: number, of: number, size: number) => Math.min(Math.max(0, Math.round((origin / of) * size)), size - side);
  return { originX: at(square.originX, picked.width, width), originY: at(square.originY, picked.height, height), width: side, height: side };
}

/**
 * Crops and resizes on the phone (512 px JPEG, upright), then uploads it: small, so no proxy limit gets
 * in the way, and the server only checks and re-encodes it (PLAN.md 9.3d). userId: the admin setting a
 * player's photo; none: your own.
 */
export async function uploadPhoto(picked: Picked, square: Square, token: string, userId?: number): Promise<string | null> {
  // The picture as the image tool reads it: its size can differ from what the picker said (an Android
  // camera photo stored sideways with a rotation tag), so the square is carried over as a share of each
  // side and kept inside the picture in whole pixels. A crop past an edge fails on the phone.
  let full = await ImageManipulator.manipulate(picked.uri).renderAsync();
  // Read sideways (width and height swapped against what was shown): turned upright first, a quarter turn
  // clockwise (how a phone stores a portrait photo), so the square lands where it was placed.
  const swapped = picked.width !== picked.height && (full.width > full.height) !== (picked.width > picked.height);
  if (swapped) full = await ImageManipulator.manipulate(full).rotate(90).renderAsync();
  const fit = cropIn(full.width, full.height, picked, square);
  const ctx = ImageManipulator.manipulate(full);
  ctx.crop(fit);
  ctx.resize({ width: 512, height: 512 });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });

  const form = new FormData();
  if (Platform.OS === 'web') {
    form.append('file', await (await fetch(saved.uri)).blob(), 'photo.jpg');
  } else {
    // Expo's fetch sends a file it can read the bytes of (expo-file-system's File), not React Native's
    // { uri, name, type } (that failed with "Unsupported FormDataPart implementation").
    form.append('file', new File(saved.uri) as unknown as Blob);
  }
  const path = userId == null ? '/v1/me/photo' : `/v1/admin/users/${userId}/photo`;
  const res = await fetch(`${API_URL}${path}`, { method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body: form });
  if (res.ok) return null;
  try {
    const body = (await res.json()) as { message?: string };
    return body.message ?? "Couldn't save your photo.";
  } catch {
    return "Couldn't save your photo.";
  }
}
