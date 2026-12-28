// Room for a picture behind Today's title (B673, B781). All in px from the start of `<main>`.

/** Between the longest line of words and the picture. */
const GAP = 24;
/** Narrower than this, the header has no room beside its words. */
const MIN_PAGE_WIDTH = 600;
/** Every picture is this high at its full size. */
const PICTURE_HEIGHT = 134;
/** Between the line under the title and a picture under it. */
const GAP_UNDER = 8;

export interface PictureSizes {
  /** The picture's own width, so it ends at the page's end. */
  width: number;
  /** From its start to the far side of its main part: free of words and buttons. */
  needs: number;
  /** The same for all that is best seen, kept free when the page has the room. Left out: `needs`. */
  wants?: number;
}

export interface PageSizes {
  pageWidth: number;
  /** Where the longest line of words ends; 0 is not measured. */
  wordsEnd: number;
  /** Where the header's first button starts. */
  buttonsStart: number;
}

/** Where a picture stands. */
export interface PicturePlace {
  start: number;
  /** It ends before the page does, so its end must fade out. */
  isShort: boolean;
  /** Its size, 1 or less, when it stands under the words and not beside them. */
  under?: number;
}

/** What a picture under the words takes from the words' end to the first card. */
export const roomUnder = (place: PicturePlace | null): number =>
  place?.under ? Math.ceil(PICTURE_HEIGHT * place.under) + GAP_UNDER : 0;

/**
 * The picture's place, or null while the words are not measured: only the sky shows. It ends at the page's
 * end; on a very wide page, where the buttons are far from that end, it moves to before them. With no room
 * for its main part (a phone, large text) it stands under the words, so small that this part fits.
 */
export function pictureRoom({
  width,
  needs,
  wants = needs,
  pageWidth,
  wordsEnd,
  buttonsStart,
}: PictureSizes & PageSizes): PicturePlace | null {
  if (wordsEnd === 0) return null;
  const atEnd = pageWidth - width;
  const start = Math.max(wordsEnd + GAP, Math.min(atEnd, buttonsStart - wants));
  if (pageWidth >= MIN_PAGE_WIDTH && start + needs <= buttonsStart) {
    return { start, isShort: start < atEnd };
  }
  return { start: Math.max(0, atEnd), isShort: false, under: Math.min(1, pageWidth / needs) };
}
