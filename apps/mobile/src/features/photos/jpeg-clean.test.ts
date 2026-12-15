// Spec: agent-os/specs/2026-12-15-1510-photo-shrink (B171: EXIF and GPS never leave the phone)
import { describe, expect, it } from "vitest";
import {
  APP0,
  APP1,
  APP2,
  APP13,
  APP14,
  COM,
  DHT,
  DQT,
  EOI,
  jpeg,
  jpegWithGps,
  markersOf,
  plainJpeg,
  SOF0,
  SOF2,
  SOS,
  scan,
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

  it("Given a JPEG with APP3 to APP12 and APP15 segments, when it is cleaned, then only APP0, ICC APP2 and APP14 are left", () => {
    const jfif = segment(APP0, "JFIF\0\x01\x01\0\0\x01\0\x01\0\0");
    const tables = segment(DQT, [0, 1, 2, 3]);
    const frame = segment(SOF0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
    const others = [0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xeb, 0xec, 0xef].map((m) =>
      segment(m, "maker GPS note"),
    );
    const bytes = jpeg([jfif, ...others, tables, frame]);

    const cleaned = cleanJpeg(bytes);

    expect(cleaned.ok).toBe(true);
    if (!cleaned.ok) return;
    expect(Array.from(cleaned.value)).toEqual(Array.from(jpeg([jfif, tables, frame])));
  });

  it("Given a JPEG with an MPF APP2 segment, when it is cleaned, then the MPF segment is removed and the ICC one kept", () => {
    const icc = segment(APP2, "ICC_PROFILE\0\x01\x01colour");
    const mpf = segment(APP2, "MPF\0MM\0*GPS");
    const frame = segment(SOF0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
    const bytes = jpeg([mpf, icc, frame]);

    const cleaned = cleanJpeg(bytes);

    expect(cleaned.ok).toBe(true);
    if (!cleaned.ok) return;
    expect(Array.from(cleaned.value)).toEqual(Array.from(jpeg([icc, frame])));
  });

  it("Given a progressive JPEG with metadata between its scans, when it is cleaned, then every scan and table is kept byte for byte and the metadata is removed", () => {
    const frame = segment(SOF2, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
    const huffman = segment(DHT, [0x10, 1, 2, 3]);
    const sos = segment(SOS, [1, 1, 0, 0, 0x3f, 0]);
    const first = [...sos, 0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56];
    const second = [...sos, 0x78, 0xff, 0x00, 0x9a];
    const exif = segment(APP1, "Exif\0\0GPS");
    const tail = [...first, ...huffman, ...exif, ...second, 0xff, EOI];

    const cleaned = cleanJpeg(jpeg([frame], tail));

    expect(cleaned.ok).toBe(true);
    if (!cleaned.ok) return;
    expect(Array.from(cleaned.value)).toEqual(
      Array.from(jpeg([frame], [...first, ...huffman, ...second, 0xff, EOI])),
    );
  });

  it("Given a JPEG with bytes after its end marker, when it is cleaned, then it ends at the end marker", () => {
    const frame = segment(SOF0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
    const tail = [...scan(), 0xff, 0xd8, ...segment(APP1, "Exif\0\0GPS"), 0xff, EOI];

    const cleaned = cleanJpeg(jpeg([frame], tail));

    expect(cleaned.ok).toBe(true);
    if (!cleaned.ok) return;
    expect(Array.from(cleaned.value)).toEqual(Array.from(jpeg([frame])));
  });
});
