/**
 * F47 — finds out what a file really is from its first bytes, and removes what a photo says about
 * itself: place, time, phone model and captions. Done here, so it does not depend on the app.
 */
export const FILE_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
} as const;
export type FileType = keyof typeof FILE_TYPES;

const startsWith = (b: Uint8Array, bytes: number[]) => bytes.every((v, i) => b[i] === v);

function typeOf(b: Uint8Array): FileType | null {
  if (startsWith(b, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  return null;
}

function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** Which way up the photo is (1–8), from its EXIF block; the only thing kept of it. */
function orientationOf(segment: Uint8Array): number {
  // Marker, length, then "Exif\0\0" and a TIFF header.
  if (segment.length < 18 || !startsWith(segment.subarray(4), [0x45, 0x78, 0x69, 0x66, 0, 0])) return 1;
  const tiff = new DataView(segment.buffer, segment.byteOffset + 10, segment.length - 10);
  const little = tiff.getUint16(0) === 0x4949;
  const ifd = tiff.getUint32(4, little);
  if (ifd + 2 > tiff.byteLength) return 1;
  const count = tiff.getUint16(ifd, little);
  for (let i = 0; i < count; i += 1) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > tiff.byteLength) return 1;
    if (tiff.getUint16(entry, little) === 0x0112) {
      const value = tiff.getUint16(entry + 8, little);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}

/** An EXIF block that holds the orientation and nothing else. */
const orientationSegment = (value: number) =>
  Uint8Array.from([
    0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0,
    value, 0, 0, 0, 0, 0, 0,
  ]);

/** Keeps the picture, JFIF, colour profile and Adobe colour marker. Whatever follows the picture goes too. */
function cleanJpeg(b: Uint8Array): Uint8Array | null {
  const kept: Uint8Array[] = [];
  let orientation = 1;
  let pictures = 0;
  let at = 2;
  while (at + 1 < b.length) {
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1]!;
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0xd9) {
      if (pictures === 0) return null;
      const head = [b.subarray(0, 2), ...(orientation === 1 ? [] : [orientationSegment(orientation)])];
      return join([...head, ...kept, b.subarray(at, at + 2)]);
    }
    if (at + 3 >= b.length) return null;
    const end = at + 2 + ((b[at + 2]! << 8) | b[at + 3]!);
    if (end < at + 4 || end > b.length) return null;
    const segment = b.subarray(at, end);
    if (marker === 0xe1) orientation = Math.max(orientation, orientationOf(segment));
    const app = marker >= 0xe0 && marker <= 0xef;
    if (marker !== 0xfe && (!app || marker === 0xe0 || marker === 0xe2 || marker === 0xee)) kept.push(segment);
    at = end;
    if (marker !== 0xda) continue;
    // The picture itself, up to the next marker that is not part of it.
    pictures += 1;
    const from = at;
    while (at + 1 < b.length) {
      if (b[at] === 0xff && b[at + 1] !== 0 && b[at + 1] !== 0xff && (b[at + 1]! < 0xd0 || b[at + 1]! > 0xd7)) break;
      at += 1;
    }
    kept.push(b.subarray(from, at));
  }
  return null;
}

/** Only what is needed to show the picture. */
const PNG_CHUNKS = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'bKGD', 'pHYs']);

function cleanPng(b: Uint8Array): Uint8Array | null {
  const view = new DataView(b.buffer, b.byteOffset, b.length);
  const kept = [b.subarray(0, 8)];
  let at = 8;
  while (at + 12 <= b.length) {
    const end = at + 12 + view.getUint32(at);
    if (end > b.length) return null;
    const name = String.fromCharCode(...b.subarray(at + 4, at + 8));
    if (PNG_CHUNKS.has(name)) kept.push(b.subarray(at, end));
    if (name === 'IEND') return join(kept);
    at = end;
  }
  return null;
}

/** Null when it is not a whole JPEG, PNG or PDF. */
export function cleanFile(bytes: Uint8Array): { type: FileType; bytes: Uint8Array } | null {
  const type = typeOf(bytes);
  if (!type) return null;
  const clean = type === 'image/jpeg' ? cleanJpeg(bytes) : type === 'image/png' ? cleanPng(bytes) : bytes;
  return clean && { type, bytes: clean };
}
