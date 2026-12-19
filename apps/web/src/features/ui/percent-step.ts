// The whole-percent stepper's rule (F4), moved down from team for the job drawer (B260).

/** One step of the stepper, kept to whole percents 0 to 100 (F4). */
export const stepPercent = (percent: number, delta: number): number =>
  Math.min(100, Math.max(0, percent + delta));
