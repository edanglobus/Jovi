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

/**
 * `withinLimit` for a request: too late, the request is stopped too. So it is when its caller stops
 * `callerSignal`. Not `AbortSignal.any`: Safari has it only since 17.4.
 */
export function stopAfter<T>(
  limitMs: number,
  ask: (signal: AbortSignal) => Promise<T>,
  callerSignal?: AbortSignal | null,
): Promise<T> {
  const request = new AbortController();
  const stop = () => request.abort();
  if (callerSignal?.aborted) stop();
  const work = ask(request.signal);
  callerSignal?.addEventListener("abort", stop);
  return withinLimit(work, limitMs)
    .catch((error: unknown) => {
      stop();
      throw error;
    })
    .finally(() => callerSignal?.removeEventListener("abort", stop));
}

const UPLOAD_LIMIT_MS = 35_000;
/** 8 KB a second: slower than a phone plan that was slowed down. */
const SLOWEST_BYTES_PER_MS = 8;

/** How long a file may take to Storage. `fetch` can't say that it still moves, so its size counts. */
export const uploadLimitMs = (bytes: number): number =>
  UPLOAD_LIMIT_MS + bytes / SLOWEST_BYTES_PER_MS;
