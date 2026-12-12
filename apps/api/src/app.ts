import { Hono } from "hono";
import {
  type AppEnv,
  auth,
  createErrorHandler,
  notFoundHandler,
  requestContext,
  type TokenVerifier,
} from "./platform/http";
import type { Logger } from "./platform/logger";
import type { ErrorReporter } from "./platform/monitoring";

export interface AppDeps {
  logger: Logger;
  errorReporter: ErrorReporter;
  gcpProjectId?: string | undefined;
  verifyToken: TokenVerifier;
}

/** Builds the HTTP app. Kept apart from server.ts so tests can call it without a port. */
export function createApp(deps: AppDeps) {
  const app = new Hono<AppEnv>();

  app.use(requestContext(deps.logger, deps.gcpProjectId));
  app.onError(createErrorHandler(deps.errorReporter));
  app.notFound(notFoundHandler);

  app.get("/health", (c) => c.json({ status: "ok" }));
  // Every /v1 route needs a signed-in caller; each route then declares its permission.
  app.use("/v1/*", auth(deps.verifyToken));

  return app;
}
