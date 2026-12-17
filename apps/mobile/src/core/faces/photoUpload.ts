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

/**
 * Crops and resizes on the phone (512 px JPEG, upright), then uploads it: small, so no proxy limit gets
 * in the way, and the server only checks and re-encodes it (PLAN.md 9.3d). userId: the admin setting a
 * player's photo; none: your own.
 */
export async function uploadPhoto(picked: Picked, square: Square, token: string, userId?: number): Promise<string | null> {
  const ctx = ImageManipulator.manipulate(picked.uri);
  ctx.crop({ originX: Math.round(square.originX), originY: Math.round(square.originY), width: Math.round(square.side), height: Math.round(square.side) });
  ctx.resize({ width: 512, height: 512 });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });

  const form = new FormData();
  if (Platform.OS === 'web') {
    form.append('file', await (await fetch(saved.uri)).blob(), 'photo.jpg');
  } else {
    // React Native's FormData takes a file by its uri.
    form.append('file', { uri: saved.uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob);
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
