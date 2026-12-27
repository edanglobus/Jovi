// Sentry adapter (B860). Only @sentry/core: @sentry/node would hook into http, the database and the console,
// where customers' data is. Spec: agent-os/specs/2026-12-27-1430-error-tracking
import { cleanReport, createReportLimit, errorToReport } from "@jovi/shared";
import { createStackParser, createTransport, Scope } from "@sentry/core";
import { nodeStackLineParser, ServerRuntimeClient } from "@sentry/core/server";
import type { Logger } from "../../platform/logger";
import type { ErrorTracker } from "./port";

/** Of the free plan's 5,000 a month (spec, "What is worth a report"). */
const MAX_PER_HOUR = 100;
const MAX_WAIT_MS = 2000;
/** A stuck call must not hold a place among the open ones for good. */
const SEND_LIMIT_MS = 10_000;

interface SentryOptions {
  dsn: string;
  environment: string;
  logger: Logger;
  fetch: typeof globalThis.fetch;
}

export function createSentryTracker({
  dsn,
  environment,
  logger,
  fetch,
}: SentryOptions): ErrorTracker {
  // Sentry keeps its own failures to itself, so each is written down here (standards/global/errors.md).
  const failed = () => logger.warn("error report not sent");
  const mayLeave = createReportLimit({ perHour: MAX_PER_HOUR });
  const client = new ServerRuntimeClient({
    dsn,
    environment,
    platform: "node",
    integrations: [],
    stackParser: createStackParser(nodeStackLineParser()),
    sendClientReports: false,
    beforeSend: (event) => {
      const report = cleanReport(event, "api");
      return mayLeave(report) ? report : null;
    },
    transport: (options) =>
      createTransport(options, async ({ body }) => {
        const answer = await fetch(options.url, {
          method: "POST",
          headers: options.headers ?? {},
          body: body as string,
          signal: AbortSignal.timeout(SEND_LIMIT_MS),
        }).catch((error: unknown) => {
          failed();
          throw error;
        });
        if (!answer.ok) failed();
        // Sentry says here to slow down; its own transport then waits.
        return {
          statusCode: answer.status,
          headers: {
            "x-sentry-rate-limits": answer.headers.get("x-sentry-rate-limits"),
            "retry-after": answer.headers.get("retry-after"),
          },
        };
      }),
  });
  client.init();

  return {
    capture(error, context) {
      try {
        // A scope of its own, so nothing is carried from one error to the next.
        const scope = new Scope();
        scope.setTags(context as Record<string, string>);
        client.captureException(errorToReport(error), undefined, scope);
      } catch {
        failed();
      }
    },
    async flush() {
      try {
        if (!(await client.flush(MAX_WAIT_MS))) failed();
      } catch {
        failed();
      }
    },
  };
}
