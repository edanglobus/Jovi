import { Hono } from "hono";
import { type AppEnv, createErrorHandler, notFoundHandler, requestContext } from "./platform/http";
import type { Logger } from "./platform/logger";
import type { ErrorReporter } from "./platform/monitoring";

export interface AppDeps {
  logger: Logger;
  errorReporter: ErrorReporter;
  gcpProjectId?: string | undefined;
}

/** Builds the HTTP app. Kept apart from server.ts so tests can call it without a port. */
export function createApp(deps: AppDeps) {
  const app = new Hono<AppEnv>();

  app.use(requestContext(deps.logger, deps.gcpProjectId));
  app.onError(createErrorHandler(deps.errorReporter));
  app.notFound(notFoundHandler);

  app.get("/health", (c) => c.json({ status: "ok" }));

  return app;
}
