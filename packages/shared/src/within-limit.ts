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
