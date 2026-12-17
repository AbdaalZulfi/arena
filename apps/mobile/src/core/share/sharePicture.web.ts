import type { Picture } from '@/src/core/share/sharePicture';

/** The last picture drawn, so a tap shares at once (Safari only allows sharing right after a tap). */
let ready: { svg: string; png: Promise<Blob> } | null = null;

async function draw({ svg, width, height }: Picture): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(image, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No picture'))), 'image/png'),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function preparePicture(picture: Picture): void {
  if (ready?.svg === picture.svg) return;
  const png = draw(picture);
  png.catch(() => (ready = null));
  ready = { svg: picture.svg, png };
}

/** The browser's share sheet where it can share files (iPhone, Android), else a download. */
export async function sharePicture(picture: Picture): Promise<{ saved: boolean }> {
  preparePicture(picture);
  const png = await ready!.png;
  const file = new File([png], `${picture.name}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      // Closing the share sheet isn't an error.
      if (!(e instanceof DOMException && e.name === 'AbortError')) throw e;
    }
    return { saved: false };
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(png);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return { saved: true };
}
