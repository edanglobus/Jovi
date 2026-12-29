// Where a free spot is drawn in a day by the hour (B908).

/**
 * A short job is drawn taller than its time, so its words fit. What starts right after it goes under the drawn
 * block, not under its words.
 */
export function topUnder(
  startMinute: number,
  jobs: readonly { startMinute: number; minutes: number }[],
  { topOf, hour, lowest }: { topOf: (minute: number) => number; hour: number; lowest: number },
): number {
  const drawnTaller = jobs.filter(
    (job) => job.startMinute < startMinute && (job.minutes / 60) * hour < lowest,
  );
  return Math.max(
    topOf(startMinute),
    ...drawnTaller.map((job) => topOf(job.startMinute) + lowest + 1),
  );
}
