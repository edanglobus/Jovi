// A small in-memory limiter: at most `limit` hits per key in each fixed window.
// Per API instance (see agent-os/specs/2026-12-14-1900-join-rate-limit). No business rules here.

export interface RateLimiter {
  /** Counts one hit. False when the key already used its hits in this window. */
  hit(key: string): boolean;
  /** True when the key has no hits left, without counting. */
  isFull(key: string): boolean;
  /** Keys held now (for tests and memory checks). */
  size(): number;
}

export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  now?: () => number;
}): RateLimiter {
  const { limit, windowMs, now = Date.now } = options;
  const windows = new Map<string, { startedAt: number; count: number }>();
  let nextSweep = now() + windowMs;

  // Once per window, drop keys whose window ended, so memory follows recent callers only.
  const sweep = (at: number) => {
    if (at < nextSweep) return;
    for (const [key, entry] of windows) {
      if (at - entry.startedAt >= windowMs) windows.delete(key);
    }
    nextSweep = at + windowMs;
  };
  const current = (key: string, at: number) => {
    const entry = windows.get(key);
    return entry && at - entry.startedAt < windowMs ? entry : undefined;
  };

  return {
    hit(key) {
      const at = now();
      sweep(at);
      const entry = current(key, at);
      if (!entry) {
        windows.set(key, { startedAt: at, count: 1 });
        return limit > 0;
      }
      if (entry.count >= limit) return false;
      entry.count += 1;
      return true;
    },
    isFull: (key) => (current(key, now())?.count ?? 0) >= limit,
    size: () => windows.size,
  };
}
