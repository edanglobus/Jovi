// Port for an error tracker (Sentry first). The Sentry adapter will live in
// integrations/error-tracking; platform code only knows this interface.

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

/** Default until Sentry is set up: logs already hold the error, so do nothing more. */
export function createNoopErrorReporter(): ErrorReporter {
  return { capture: () => undefined };
}

/** Records captured errors. For tests. */
export function createFakeErrorReporter(): ErrorReporter & {
  captured: { error: unknown; context: ErrorContext }[];
} {
  const captured: { error: unknown; context: ErrorContext }[] = [];
  return { captured, capture: (error, context) => captured.push({ error, context }) };
}
