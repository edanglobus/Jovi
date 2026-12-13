import { getHealth } from "@jovi/shared";
import { Hono } from "hono";
import {
  type AppEnv,
  auth,
  createErrorHandler,
  mountDocs,
  mountRoute,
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
  /** Serve /docs and /openapi.json. Off in production unless API_DOCS=on. */
  docs?: boolean;
}

/** Builds the HTTP app. Kept apart from server.ts so tests can call it without a port. */
export function createApp(deps: AppDeps) {
  const app = new Hono<AppEnv>();

  app.use(requestContext(deps.logger, deps.gcpProjectId));
  app.onError(createErrorHandler(deps.errorReporter));
  app.notFound(notFoundHandler);

  // Routes come from the contract in @jovi/shared (agent-os/standards/api/http-contract.md).
  mountRoute(app, getHealth, () => ({ status: "ok" as const }));
  if (deps.docs) mountDocs(app);
  // Every /v1 route needs a signed-in caller; each route then declares its permission.
  app.use("/v1/*", auth(deps.verifyToken));
  // Module routes go below auth: Hono runs middleware only for routes added after it.

  return app;
}
