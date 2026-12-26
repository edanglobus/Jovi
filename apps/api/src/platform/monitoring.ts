// Port for an error tracker (Sentry first). The Sentry adapter will live in
// integrations/error-tracking; platform code only knows this interface.

import { safeError } from "./safe-error";

export interface ErrorContext {
  requestId?: string;
  businessId?: string;
  userId?: string;
  route?: string;
  [key: string]: unknown;
}

export interface ErrorReporter {
  capture(error: unknown, context: ErrorContext): void;
}

/**
 * Every reporter goes through this where it is made, so no caller can send a tracker a raw ZodError,
 * which may hold a person's name (B742).
 */
export function safeReporter(reporter: ErrorReporter): ErrorReporter {
  return { capture: (error, context) => reporter.capture(safeError(error), context) };
}

/** Default until Sentry is set up: logs already hold the error, so do nothing more. */
export function createNoopErrorReporter(): ErrorReporter {
  return { capture: () => undefined };
}

/** Records captured errors, made safe as in `server.ts`. For tests. */
export function createFakeErrorReporter(): ErrorReporter & {
  captured: { error: unknown; context: ErrorContext }[];
} {
  const captured: { error: unknown; context: ErrorContext }[] = [];
  const reporter = safeReporter({
    capture: (error, context) => captured.push({ error, context }),
  });
  return { captured, ...reporter };
}
