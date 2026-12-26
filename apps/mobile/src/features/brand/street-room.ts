// Room for the street beside Today's title (B676), in px from the screen's start.

/** From the first house to the street's end, so its last house stands at the screen's end. */
const STREET = 184;
/** Between the longest line of words and the first house. */
const GAP = 12;
/** The mascot's place, from the first house. */
export const MASCOT_FROM = 60;
export const MASCOT_SIZE = 92;

/**
 * Where the houses start, or null: he would not fit beside the words (large text, a narrow phone, a
 * long line) or they are not measured, so only the sky shows.
 */
export function streetRoom({
  pageWidth,
  wordsEnd,
}: {
  pageWidth: number;
  wordsEnd: number | null;
}): number | null {
  if (wordsEnd === null) return null;
  const start = Math.max(wordsEnd + GAP, pageWidth - STREET);
  return start + MASCOT_FROM + MASCOT_SIZE <= pageWidth ? start : null;
}
