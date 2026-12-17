import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export interface Picture {
  /** The picture as SVG (the web draws it from this). */
  svg: string;
  width: number;
  height: number;
  /** Without the extension. */
  name: string;
  /** Android: the drawn picture as a PNG (base64), from react-native-svg. */
  capture: () => Promise<string>;
}

/** Nothing to prepare on a phone: the picture is captured when it's shared. */
export function preparePicture(_picture: Picture): void {}

/** Opens the phone's share sheet with the picture as a PNG. True: it was saved to the device instead (web only). */
export async function sharePicture(picture: Picture): Promise<{ saved: boolean }> {
  const file = new File(Paths.cache, `${picture.name}.png`);
  if (file.exists) file.delete();
  await file.write(await picture.capture(), { encoding: 'base64' });
  await Sharing.shareAsync(file.uri, { mimeType: 'image/png', dialogTitle: 'Share' });
  return { saved: false };
}
