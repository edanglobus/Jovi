import { getHealth } from "@jovi/shared";
import { Hono } from "hono";
import { createCustomersModule, mountCustomerRoutes } from "./modules/customers";
import { createDispatchModule, mountDispatchRoutes } from "./modules/dispatch";
import { createIdentityModule, mountIdentityRoutes } from "./modules/identity";
import { createJobsModule, mountJobRoutes } from "./modules/jobs";
import { createLedgerModule, mountLedgerRoutes } from "./modules/ledger";
import { type Db, unavailableDb } from "./platform/db";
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
  /** Serve /docs and /openapi.json. Only when API_DOCS=on. */
  docs?: boolean;
  /** Not set: every call that needs the database answers 503 (no DATABASE_URL). */
  db?: Db;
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
  const db = deps.db ?? unavailableDb;
  const jobs = createJobsModule({ db });
  mountIdentityRoutes(app, createIdentityModule({ db, jobTypes: jobs.jobTypes }));
  mountCustomerRoutes(app, createCustomersModule({ db }));
  mountJobRoutes(app, jobs);
  mountDispatchRoutes(app, createDispatchModule({ db }));
  mountLedgerRoutes(app, createLedgerModule({ db }));

  return app;
}
