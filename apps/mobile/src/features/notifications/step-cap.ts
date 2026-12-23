// Time caps for calls to the phone, so one that never answers can't block the next step (B388).
// Spec: agent-os/specs/2026-12-23-0009-push-follow-ups

/** The work's own end, or a TimeoutError after `ms`. The work itself is not stopped. */
export function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cap = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(Object.assign(new Error("took too long"), { name: "TimeoutError" }));
    }, ms);
  });
  return Promise.race([work, cap]).finally(() => clearTimeout(timer));
}

export const isTimeout = (error: unknown) =>
  error instanceof Error && error.name === "TimeoutError";

/** Runs `next` after `first`, also when `first` fails or takes longer than `ms`. */
export async function cappedThen(
  first: () => Promise<unknown>,
  ms: number,
  next: () => Promise<unknown>,
): Promise<void> {
  try {
    await within(first(), ms);
  } finally {
    await next();
  }
}
