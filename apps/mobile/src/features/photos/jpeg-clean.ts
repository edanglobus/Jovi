// Removes metadata from a JPEG before it leaves the phone (B171): EXIF holds GPS, and we do not
// trust the shrinker to drop it. A keep-list, so an unknown segment is dropped, never sent. The
// image data is copied byte for byte. Spec: agent-os/specs/2026-12-15-1510-photo-shrink
import { type PhotoResult, photoFail, photoOk } from "./photo-result";

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const APP0 = 0xe0;
const APP2 = 0xe2;
const APP14 = 0xee;
// DHT, DAC, DQT, DNL, DRI.
const tables = new Set([0xc4, 0xcc, 0xdb, 0xdc, 0xdd]);
// SOF0-SOF15 without DHT (C4), JPG (C8) and DAC (CC).
const isFrame = (marker: number) =>
  marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
// Restart markers: no length after them.
const isRestart = (marker: number) => marker >= 0xd0 && marker <= 0xd7;

const unreadable = () => photoFail<Uint8Array>("photo_unreadable", "The photo could not be read");

const startsWith = (payload: Uint8Array, text: string) =>
  payload.length >= text.length && Array.from(text).every((c, i) => payload[i] === c.charCodeAt(0));

/** APP0 only as JFIF, APP2 only as an ICC colour profile (not MPF), APP14 only as Adobe. */
function keepSegment(marker: number, payload: Uint8Array): boolean {
  if (tables.has(marker) || isFrame(marker)) return true;
  if (marker === APP0) return startsWith(payload, "JFIF\0");
  if (marker === APP2) return startsWith(payload, "ICC_PROFILE\0");
  if (marker === APP14) return startsWith(payload, "Adobe");
  return false;
}

/** Where the scan data that starts at `at` ends: the next marker that is not a restart. */
function scanEnd(bytes: Uint8Array, at: number): number {
  for (let i = at; i + 1 < bytes.length; i++) {
    if (bytes[i] !== 0xff) continue;
    const next = bytes[i + 1] ?? 0;
    // 0xFF00 is a stuffed data byte; 0xFFFF is fill before a marker.
    if (next !== 0x00 && next !== 0xff && !isRestart(next)) return i;
  }
  return bytes.length;
}

/** One step of the walk: where the next marker starts, the bytes kept; null when broken. */
type Step = { next: number; keep: Uint8Array | null; scan?: true; end?: true } | null;

function step(bytes: Uint8Array, at: number): Step {
  if (bytes[at] !== 0xff) return null;
  const marker = bytes[at + 1] ?? 0;
  // Fill bytes before a marker.
  if (marker === 0xff) return { next: at + 1, keep: null };
  // Anything after the end marker (a second image, a trailer) is dropped.
  if (marker === EOI) return { next: bytes.length, keep: bytes.subarray(at, at + 2), end: true };
  if (isRestart(marker) || marker === 0x01) return { next: at + 2, keep: null };
  if (at + 3 >= bytes.length) return null;
  const length = ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0);
  const end = at + 2 + length;
  if (length < 2 || end > bytes.length) return null;
  if (marker === SOS) {
    // A progressive JPEG has several scans: the walk goes on after each one.
    const dataEnd = scanEnd(bytes, end);
    return { next: dataEnd, keep: bytes.subarray(at, dataEnd), scan: true };
  }
  const keep = keepSegment(marker, bytes.subarray(at + 4, end));
  return { next: end, keep: keep ? bytes.subarray(at, end) : null };
}

/** The JPEG with only image segments kept, ending at its end marker; `photo_unreadable` if broken. */
export function cleanJpeg(bytes: Uint8Array): PhotoResult<Uint8Array> {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== SOI) return unreadable();
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let sawScan = false;
  let at = 2;
  while (at + 1 < bytes.length) {
    const next = step(bytes, at);
    if (!next) return unreadable();
    if (next.keep) kept.push(next.keep);
    if (next.scan) sawScan = true;
    // An end marker with no scan before it: no image in it.
    if (next.end) return sawScan ? photoOk(join(kept)) : unreadable();
    at = next.next;
  }
  // No end marker: the file was cut short.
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
