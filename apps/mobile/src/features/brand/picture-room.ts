// Room for a picture beside Today's title (B676, B782), in px from the screen's start.

/** Between the longest line of words and the picture. */
const GAP = 12;

/**
 * Where the picture starts, or null: its main part would not fit beside the words (large text, a narrow
 * phone, a long line) or they are not measured, so only the sky shows.
 */
export function pictureRoom({
  width,
  needs,
  pageWidth,
  wordsEnd,
}: {
  /** The picture's own width, so it ends at the screen's end. */
  width: number;
  /** From its start to the far side of its main part. */
  needs: number;
  pageWidth: number;
  wordsEnd: number | null;
}): number | null {
  if (wordsEnd === null) return null;
  const start = Math.max(wordsEnd + GAP, pageWidth - width);
  return start + needs <= pageWidth ? start : null;
}
