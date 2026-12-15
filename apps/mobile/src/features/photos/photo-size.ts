// How big a job photo leaves the phone (B171, scale-1000.md): long edge 1600 px, JPEG 70%.
// Spec: agent-os/specs/2026-12-15-1510-photo-shrink

/** The long edge of a sent photo, in pixels. */
export const PHOTO_LONG_EDGE = 1600;
/** JPEG quality of a sent photo, 0 to 1. */
export const PHOTO_QUALITY = 0.7;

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
