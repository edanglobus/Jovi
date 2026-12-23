// How big a photo is sent, from the phone (B171, scale-1000.md) and the web (B321): a job photo
// 1600 px at JPEG 70%, a receipt 2400 px at 80% so small print stays readable (B237).
// Specs: agent-os/specs/2026-12-15-1510-photo-shrink, agent-os/specs/2026-12-19-0215-receipt-photo-size
import type { AttachmentKind } from "./contract/files";

/** The long edge of a sent photo, in pixels. */
export const PHOTO_LONG_EDGE = 1600;
/** JPEG quality of a sent photo, 0 to 1. */
export const PHOTO_QUALITY = 0.7;
/** The long edge of a sent receipt, in pixels. */
export const RECEIPT_LONG_EDGE = 2400;
/** JPEG quality of a sent receipt, 0 to 1. */
export const RECEIPT_QUALITY = 0.8;

export interface PhotoRule {
  longEdge: number;
  quality: number;
}

const rules: Record<AttachmentKind, PhotoRule> = {
  photo: { longEdge: PHOTO_LONG_EDGE, quality: PHOTO_QUALITY },
  receipt: { longEdge: RECEIPT_LONG_EDGE, quality: RECEIPT_QUALITY },
};

/** The size and quality a photo of this kind is sent at. */
export function photoRuleFor(kind: AttachmentKind): PhotoRule {
  return { ...rules[kind] };
}

export interface PhotoSize {
  width: number;
  height: number;
}

/** The size with the long edge at `longEdge`, in whole pixels; a smaller photo keeps its size. */
export function fitLongEdge(width: number, height: number, longEdge: number): PhotoSize {
  const long = Math.max(width, height);
  if (long <= longEdge) return { width: Math.round(width), height: Math.round(height) };
  const scale = longEdge / long;
  return width >= height
    ? { width: longEdge, height: Math.max(1, Math.round(height * scale)) }
    : { width: Math.max(1, Math.round(width * scale)), height: longEdge };
}
