// HTTP side of the caller's own businesses (B80, spec 2026-12-19-1430-new-job-business-picker).
import { listMyBusinesses as listMyBusinessesRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { type AppEnv, mountRoute } from "../../../../platform/http";
import type { listMyBusinesses } from "../../application/my-businesses";

export interface MyBusinessesRouteDeps {
  listMyBusinesses: ReturnType<typeof listMyBusinesses>;
}

export function mountMyBusinessesRoutes(app: Hono<AppEnv>, deps: MyBusinessesRouteDeps) {
  // noBusinessCheck: the database answers only the caller's own live memberships.
  mountRoute(app, listMyBusinessesRoute, async ({ caller }) => {
    return deps.listMyBusinesses(caller.userId);
  });
}
