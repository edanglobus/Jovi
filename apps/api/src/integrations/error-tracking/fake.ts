import { createNoopErrorReporter } from "../../platform/monitoring";
import type { ErrorTracker } from "./port";

/** Sends nothing: the log already holds the error. For local work, CI and tests. */
export function createFakeErrorTracker(): ErrorTracker {
  return { ...createNoopErrorReporter(), flush: async () => undefined };
}
