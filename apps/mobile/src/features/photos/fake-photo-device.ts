// Test fake of the PhotoDevice port (B171): files in a map, every call recorded, no native code.
// Spec: agent-os/specs/2026-12-15-1510-photo-shrink
import { keptPhotoUri } from "./kept-folder";
import type { PhotoDevice, PutAnswer } from "./photo-device";

// The app has no @types/node (React Native types only), so type just the hash call we use.
interface NodeCrypto {
  createHash(algorithm: "sha256"): {
    update(data: Uint8Array): { digest(encoding: "hex"): string };
  };
}
const { createHash } = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:crypto") as NodeCrypto;

/** JPEG marker bytes used by the tests. */
export const SOI = 0xd8;
export const EOI = 0xd9;
export const SOS = 0xda;
export const APP0 = 0xe0;
export const APP1 = 0xe1;
export const APP2 = 0xe2;
export const APP13 = 0xed;
export const APP14 = 0xee;
export const COM = 0xfe;
export const DQT = 0xdb;
export const DHT = 0xc4;
export const SOF0 = 0xc0;
export const SOF2 = 0xc2;

const ascii = (text: string) => Array.from(text, (c) => c.charCodeAt(0));

/** One segment: FF, marker, 2-byte length (counts itself), payload. */
export function segment(marker: number, payload: string | number[]): number[] {
  const bytes = typeof payload === "string" ? ascii(payload) : payload;
  const length = bytes.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...bytes];
}

/** Start of scan plus some image data and the end marker: the part that must never change. */
export function scan(data: number[] = [0x12, 0x34, 0xff, 0x00, 0x56, 0x78]): number[] {
  return [...segment(SOS, [1, 1, 0, 0, 0x3f, 0]), ...data, 0xff, EOI];
}

/** A JPEG made of the given segments, then the scan. */
export function jpeg(segments: number[][], tail: number[] = scan()): Uint8Array {
  return Uint8Array.from([0xff, SOI, ...segments.flat(), ...tail]);
}

/** A plain JPEG with no metadata: JFIF, tables, frame, scan. */
export function plainJpeg(): Uint8Array {
  return jpeg([
    segment(APP0, "JFIF\0\x01\x01\0\0\x01\0\x01\0\0"),
    segment(DQT, [0, 1, 2, 3]),
    segment(SOF0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]),
  ]);
}

/** A JPEG whose EXIF holds GPS, with XMP, IPTC and a comment too. */
export function jpegWithGps(): Uint8Array {
  return jpeg([
    segment(APP0, "JFIF\0\x01\x01\0\0\x01\0\x01\0\0"),
    segment(APP1, "Exif\0\0MM\0*GPSLatitude40.7128GPSLongitude-74.0060"),
    segment(APP1, "http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>GPS</x:xmpmeta>"),
    segment(APP13, "Photoshop 3.0\x008BIM GPS city"),
    segment(COM, "shot at 1 Main St"),
    segment(DQT, [0, 1, 2, 3]),
    segment(SOF0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]),
  ]);
}

/** The markers of the segments before start of scan, in order. */
export function markersOf(bytes: Uint8Array): number[] {
  const markers: number[] = [];
  let at = 2;
  while (at + 3 < bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1] ?? 0;
    markers.push(marker);
    if (marker === SOS) break;
    at += 2 + (((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0));
  }
  return markers;
}

/** The bytes from start of scan to the end. */
export function scanPart(bytes: Uint8Array): number[] {
  for (let at = 2; at + 1 < bytes.length; at++) {
    if (bytes[at] === 0xff && bytes[at + 1] === SOS) return Array.from(bytes.slice(at));
  }
  return [];
}

export const hexSha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export interface FakePhotoDevice extends PhotoDevice {
  files: Map<string, Uint8Array>;
  shrinks: { uri: string; size: { width: number; height: number }; quality: number }[];
  kept: { name: string; uri: string }[];
  removed: string[];
  puts: { url: string; uri: string; mimeType: string }[];
  /** What the next PUTs answer, in order; `ok` once they run out. */
  putAnswers: PutAnswer[];
  /** What the shrinker hands back; a plain JPEG by default. */
  shrunkBytes: Uint8Array;
}

/** A fake phone for one person: kept photos go to that person's folder in the documents. */
export function fakePhotoDevice(userId: string): FakePhotoDevice {
  let made = 0;
  const device: FakePhotoDevice = {
    files: new Map(),
    shrinks: [],
    kept: [],
    removed: [],
    puts: [],
    putAnswers: [],
    shrunkBytes: plainJpeg(),
    async shrink(uri, size, quality) {
      device.shrinks.push({ uri, size, quality });
      made += 1;
      const cacheUri = `file:///cache/ImageManipulator/shrunk-${made}.jpg`;
      device.files.set(cacheUri, device.shrunkBytes);
      return { uri: cacheUri, width: size.width, height: size.height };
    },
    async readBytes(uri) {
      const bytes = device.files.get(uri);
      if (!bytes) throw new Error(`no file ${uri}`);
      return bytes;
    },
    async writeKept(name, bytes) {
      const uri = `file:///document/photos/${userId}/${name}`;
      device.files.set(uri, bytes);
      device.kept.push({ name, uri });
      return uri;
    },
    async remove(uri) {
      device.removed.push(uri);
      device.files.delete(uri);
    },
    keptUri: (name) => keptPhotoUri(name, `file:///document/photos/${userId}/`),
    keptNames: async () => device.kept.filter((k) => device.files.has(k.uri)).map((k) => k.name),
    async exists(uri) {
      return device.files.has(uri);
    },
    async sha256(bytes) {
      return hexSha256(bytes);
    },
    async put(url, uri, mimeType) {
      device.puts.push({ url, uri, mimeType });
      return device.putAnswers.shift() ?? { kind: "ok" };
    },
  };
  return device;
}
