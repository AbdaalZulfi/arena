import { Asset } from 'expo-asset';

import type { PictureSource } from '@/src/core/share/localPicture';

/** The picture written out whole (a data address): a browser draws no outside picture inside an SVG it turns into a PNG. */
export async function localPicture(source: PictureSource): Promise<string> {
  const response = await (typeof source === 'number' ? fetch(Asset.fromModule(source).uri) : fetch(source.uri, { headers: source.headers }));
  if (!response.ok) throw new Error('No picture');
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('No picture'));
    reader.readAsDataURL(blob);
  });
}
