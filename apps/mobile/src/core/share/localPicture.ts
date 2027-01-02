import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';

/** A picture to print into a shared one: a bundled one, or one from the web with its sign-in header. */
export type PictureSource = number | { uri: string; headers?: Record<string, string>; cacheKey?: string };

/** The picture as an address an SVG can draw by itself. On a phone: a file, fetched if it isn't here yet. */
export async function localPicture(source: PictureSource): Promise<string> {
  if (typeof source === 'number') {
    const asset = await Asset.fromModule(source).downloadAsync();
    return asset.localUri ?? asset.uri;
  }
  const folder = new Directory(Paths.cache, 'share');
  folder.create({ idempotent: true, intermediates: true });
  const file = new File(folder, `${(source.cacheKey ?? source.uri).replace(/[^A-Za-z0-9]+/g, '-').slice(-80)}.img`);
  if (file.exists) file.delete();
  return (await File.downloadFileAsync(source.uri, file, { headers: source.headers })).uri;
}
