const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const WORTH = new Uint8Array(128);
for (let n = 0; n < 64; n++) WORTH[B64.charCodeAt(n)] = n;

/** The bytes a base64 text stands for (a phone's JavaScript has no `atob` to lean on everywhere). */
export function bytesOf(text: string): Uint8Array<ArrayBuffer> {
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0, out = new Uint8Array((text.length / 4) * 3 - pad);
  for (let n = 0, at = 0; n < text.length; n += 4) {
    const word = (WORTH[text.charCodeAt(n)]! << 18) | (WORTH[text.charCodeAt(n + 1)]! << 12) | (WORTH[text.charCodeAt(n + 2)]! << 6) | WORTH[text.charCodeAt(n + 3)]!;
    if (at < out.length) out[at++] = word >> 16;
    if (at < out.length) out[at++] = (word >> 8) & 255;
    if (at < out.length) out[at++] = word & 255;
  }
  return out;
}
