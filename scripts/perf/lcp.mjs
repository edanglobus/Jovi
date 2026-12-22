// Sums up the LCP readings of one run. Fewer than 3 good loads is not a number we trust.

/**
 * @param {Array<number | null | undefined>} readings LCP in ms per load; null when a load failed
 * @returns {{ median: number, min: number, max: number, count: number }}
 */
export function summarizeLcp(readings) {
  const good = readings.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (good.length < 3) {
    throw new Error(`Only ${good.length} LCP readings: need at least 3 good loads.`);
  }
  const middle = Math.floor(good.length / 2);
  const median = good.length % 2 ? good[middle] : (good[middle - 1] + good[middle]) / 2;
  return {
    median: Math.round(median),
    min: Math.round(good[0]),
    max: Math.round(good.at(-1)),
    count: good.length,
  };
}
