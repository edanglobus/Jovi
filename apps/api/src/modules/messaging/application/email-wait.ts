// An email held back by the daily limit is saved as waiting, so people see it (B525, B692).
import type { Logger } from "../../../platform/logger";
import { TryLater } from "../../../platform/try-later";

/**
 * Call it with what a send threw, then pass the error on. Never throws: the wait is only what people
 * see, and another error than `TryLater` would spend one of the row's tries.
 */
export async function saveWait(
  error: unknown,
  { hold, log, what }: { hold: (until: Date) => Promise<unknown>; log: Logger; what: string },
): Promise<void> {
  if (!(error instanceof TryLater)) return;
  try {
    await hold(error.at);
  } catch (failure) {
    log.warn("email wait not saved", { what, error: failure });
  }
}
