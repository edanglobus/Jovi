/** The sheet `mascot-closed.webp`: 6 by 5 frames, the jump first, then one round of laughing. */
export const CHEER_SHEET = {
  columns: 6,
  rows: 5,
  jump: 22,
  laugh: 8,
  framesPerSecond: 16,
} as const;

const LAUGHS = 3;

/** One jump, then he laughs three times (each frame twice, so it is calm) and rests: under 5 seconds. */
export const CHEER_ORDER: readonly number[] = (() => {
  const { jump, laugh } = CHEER_SHEET;
  const jumps = Array.from({ length: jump }, (_, frame) => frame);
  const laughs = Array.from(
    { length: LAUGHS * laugh * 2 },
    (_, step) => jump + ((step >> 1) % laugh),
  );
  return [...jumps, ...laughs, jump];
})();
