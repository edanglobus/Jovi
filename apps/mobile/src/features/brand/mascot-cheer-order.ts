/**
 * The sheet `mascot-closed.webp`: 6 by 5 places. The jump first, then one round of laughing.
 * A frame that comes again is there once (B575), so three places at the end are empty.
 */
export const CHEER_SHEET = {
  columns: 6,
  rows: 5,
  jump: [0, 1, 2, 3, 4, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 13, 14, 15, 16, 17, 18, 19],
  laugh: [20, 21, 22, 23, 20, 24, 25, 26],
  framesPerSecond: 16,
} as const;

const LAUGHS = 3;

/** One jump, then he laughs three times (each frame twice, so it is calm) and rests: under 5 seconds. */
export const CHEER_ORDER: readonly number[] = (() => {
  const { jump, laugh } = CHEER_SHEET;
  const laughTwice = laugh.flatMap((frame) => [frame, frame]);
  const laughs = Array.from({ length: LAUGHS }, () => laughTwice).flat();
  return [...jump, ...laughs, laugh[0]];
})();
