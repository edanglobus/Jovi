// Spec: agent-os/specs/2026-12-15-1510-photo-shrink (B171: EXIF and GPS never leave the phone)
import { describe, expect, it } from "vitest";
import {
  APP0,
  APP1,
  APP2,
  APP13,
  APP14,
  COM,
  DQT,
  jpeg,
  jpegWithGps,
  markersOf,
  plainJpeg,
  SOF0,
  scanPart,
  segment,
} from "./fake-photo-device";
import { cleanJpeg } from "./jpeg-clean";

const text = (bytes: Uint8Array) => String.fromCharCode(...bytes);

describe("metadata removed", () => {
  it("Given a JPEG with an EXIF segment holding GPS, when it is cleaned, then no APP1 (EXIF or XMP), APP13 or comment segment is left and the image data is byte for byte the same", () => {
    const bytes = jpegWithGps();

    const cleaned = cleanJpeg(bytes);

    expect(cleaned.ok).toBe(true);
    if (!cleaned.ok) return;
    const markers = markersOf(cleaned.value);
    expect(markers).not.toContain(APP1);
    expect(markers).not.toContain(APP13);
    expect(markers).not.toContain(COM);
    expect(text(cleaned.value)).not.toContain("GPS");
    expect(scanPart(cleaned.value)).toEqual(scanPart(bytes));
    expect(scanPart(cleaned.value).length).toBeGreaterThan(0);
  });

  it("Given a JPEG with APP0, APP2 and APP14 segments, when it is cleaned, then those segments are kept", () => {
    const jfif = segment(APP0, "JFIF\0\x01\x01\0\0\x01\0\x01\0\0");
    const icc = segment(APP2, "ICC_PROFILE\0\x01\x01colour");
    const adobe = segment(APP14, "Adobe\0\x64\0\0\0\0\x01");
    const tables = segment(DQT, [0, 1, 2, 3]);
    const frame = segment(SOF0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
    const exif = segment(APP1, "Exif\0\0GPS");
    const bytes = jpeg([jfif, exif, icc, adobe, tables, frame]);

    const cleaned = cleanJpeg(bytes);

    expect(cleaned.ok).toBe(true);
    if (!cleaned.ok) return;
    expect(Array.from(cleaned.value)).toEqual(Array.from(jpeg([jfif, icc, adobe, tables, frame])));
  });

  it("Given a JPEG with no metadata, when it is cleaned, then the bytes are unchanged", () => {
    const bytes = plainJpeg();

    const cleaned = cleanJpeg(bytes);

    expect(cleaned.ok).toBe(true);
    if (!cleaned.ok) return;
    expect(Array.from(cleaned.value)).toEqual(Array.from(bytes));
  });
});
