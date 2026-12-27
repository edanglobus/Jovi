// Public API of the error-tracking integration (B860). Pick the adapter from config, nowhere else.
import type { Config } from "../../platform/config";
import type { Logger } from "../../platform/logger";
import { createFakeErrorTracker } from "./fake";
import type { ErrorTracker } from "./port";
import { createSentryTracker } from "./sentry";

export type { ErrorTracker } from "./port";

export function createErrorTracker(
  config: Pick<Config, "SENTRY_DSN" | "APP_ENV">,
  deps: { logger: Logger; fetch?: typeof globalThis.fetch },
): ErrorTracker {
  if (!config.SENTRY_DSN) return createFakeErrorTracker();
  return createSentryTracker({
    dsn: config.SENTRY_DSN,
    environment: config.APP_ENV,
    logger: deps.logger,
    fetch: deps.fetch ?? globalThis.fetch,
  });
}
