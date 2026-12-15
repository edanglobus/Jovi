// Removes metadata from a JPEG before it leaves the phone (B171): EXIF holds GPS, and we do not
// trust the shrinker to drop it. Only the segments before start of scan change; the image data
// is copied byte for byte. Spec: agent-os/specs/2026-12-15-1510-photo-shrink
import { type PhotoResult, photoFail, photoOk } from "./photo-result";

const SOI = 0xd8;
const SOS = 0xda;
// APP1 (EXIF, XMP), APP13 (IPTC), COM. APP0 (JFIF), APP2 (ICC colour) and APP14 (Adobe) stay.
const dropped = new Set([0xe1, 0xed, 0xfe]);
// Markers with no length after them.
const standalone = (marker: number) => marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);

const unreadable = () => photoFail<Uint8Array>("photo_unreadable", "The photo could not be read");

/** One step of the walk: where the next marker starts, and the bytes kept; null when broken. */
type Step = { next: number; keep: Uint8Array | null; scan?: true } | null;

function step(bytes: Uint8Array, at: number): Step {
  if (bytes[at] !== 0xff || at + 1 >= bytes.length) return null;
  const marker = bytes[at + 1] ?? 0;
  // Fill bytes before a marker.
  if (marker === 0xff) return { next: at + 1, keep: null };
  if (standalone(marker)) return { next: at + 2, keep: bytes.subarray(at, at + 2) };
  if (marker === SOS) return { next: bytes.length, keep: bytes.subarray(at), scan: true };
  if (at + 3 >= bytes.length) return null;
  const length = ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0);
  const end = at + 2 + length;
  if (length < 2 || end > bytes.length) return null;
  return { next: end, keep: dropped.has(marker) ? null : bytes.subarray(at, end) };
}

/** The JPEG without APP1, APP13 and comment segments; `photo_unreadable` when it is not a JPEG. */
export function cleanJpeg(bytes: Uint8Array): PhotoResult<Uint8Array> {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== SOI) return unreadable();
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let at = 2;
  while (at < bytes.length) {
    const next = step(bytes, at);
    if (!next) return unreadable();
    if (next.keep) kept.push(next.keep);
    if (next.scan) return photoOk(join(kept));
    at = next.next;
  }
  // No start of scan: no image in it.
  return unreadable();
}

function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
