/** Thrown by `withinLimit`: no answer came in time. */
export class NoAnswerInTime extends Error {
  constructor() {
    super("No answer in time");
    this.name = "NoAnswerInTime";
  }
}

/** Throws when `work` has not answered in time. What it still does later is the caller's to drop. */
export function withinLimit<T>(work: Promise<T>, limitMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new NoAnswerInTime()), limitMs);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

/** `withinLimit` for a request made with `signal`: too late, the request is stopped too. */
export async function stopAfter<T>(
  limitMs: number,
  ask: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const stop = new AbortController();
  try {
    return await withinLimit(ask(stop.signal), limitMs);
  } catch (error) {
    stop.abort();
    throw error;
  }
}

const UPLOAD_LIMIT_MS = 35_000;
/** 8 KB a second: slower than a phone plan that was slowed down. */
const SLOWEST_BYTES_PER_MS = 8;

/** How long a file may take to Storage. `fetch` can't say that it still moves, so its size counts. */
export const uploadLimitMs = (bytes: number): number =>
  UPLOAD_LIMIT_MS + bytes / SLOWEST_BYTES_PER_MS;
