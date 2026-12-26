// Room for the street on Today (B673). All in px from the start of `<main>`.

/** From the first house to the end of the street, so its last house stands at the page's end. */
const STREET_WIDTH = 750;
/** Between the longest line of words and the first house. */
const GAP = 24;
/** From the first house to the mascot's far side: free of words and buttons. */
const MASCOT_PLACE = 290;
/** Narrower than this, the header has no room beside its words. */
const MIN_PAGE_WIDTH = 600;

export interface StreetSizes {
  pageWidth: number;
  /** Where the longest line of words ends; 0 is not measured. */
  wordsEnd: number;
  /** Where the header's first button starts. */
  buttonsStart: number;
}

/** Where the houses start, or null: no room for them and the mascot, so only the sky shows. */
export function streetRoom({ pageWidth, wordsEnd, buttonsStart }: StreetSizes): number | null {
  if (wordsEnd === 0 || pageWidth < MIN_PAGE_WIDTH) return null;
  const start = Math.max(wordsEnd + GAP, pageWidth - STREET_WIDTH);
  return start + MASCOT_PLACE <= buttonsStart ? start : null;
}
