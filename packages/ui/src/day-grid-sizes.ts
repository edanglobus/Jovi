// The sizes of DayGrid for one phone, its text and its columns, and where it opens.
const HOUR = 56;
/** "12 PM" and the page's edge. */
const TIMES = 58;
export const EDGE = 15;
/** "Lock ch…" at normal text. */
const LEAST_COLUMN = 76;

type Window = { width: number; fontScale: number };

/** `lanes`: the columns, one with two jobs at a time counts as two. */
export function gridSizes({ width, fontScale }: Window, lanes: number) {
  const scale = Math.max(1, fontScale);
  // Very large text: the hours stop growing, and one column always fits beside them.
  const times = TIMES * Math.min(scale, 2);
  const room = width - times - EDGE;
  const lane = Math.max(Math.min(LEAST_COLUMN * scale, room), room / Math.max(1, lanes));
  return { times, lane, hour: HOUR * scale };
}

/** How far down the page opens: near now, when that is under the first screen. */
export function opensAt(hoursTop: number, nowTop: number | null, height: number): number {
  if (nowTop === null || hoursTop + nowTop < height * 0.6) return 0;
  return hoursTop + nowTop - height * 0.3;
}
