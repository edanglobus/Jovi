// Room for a picture by Today's title (B676, B782), in px from the screen's start.

/** Between the longest line of words and the picture. */
const GAP = 12;
/** Between the line under the title and a picture under it. */
const GAP_UNDER = 8;

/** Where a picture stands: beside the words, or under them at `scale` of its full size. */
export type PicturePlace = { isUnder: false; start: number } | { isUnder: true; scale: number };

/**
 * The picture's place, or null while the words are not measured: only the sky shows. With no room for its
 * main part beside the words (the greeting, large text, a narrow phone) it stands under them.
 */
export function pictureRoom({
  width,
  needs,
  under,
  pageWidth,
  wordsEnd,
}: {
  /** The picture's own width, so it ends at the screen's end. */
  width: number;
  /** From its start to the far side of its main part. */
  needs: number;
  /** The width that must show when it stands under the words. */
  under: number;
  pageWidth: number;
  wordsEnd: number | null;
}): PicturePlace | null {
  if (wordsEnd === null) return null;
  const start = Math.max(wordsEnd + GAP, pageWidth - width);
  if (start + needs <= pageWidth) return { isUnder: false, start };
  return { isUnder: true, scale: Math.min(1, pageWidth / under) };
}

/** The px a picture `height` high at its full size adds under the words. */
export const roomUnder = (place: PicturePlace | null, height: number): number =>
  place?.isUnder ? Math.ceil(height * place.scale) + GAP_UNDER : 0;
