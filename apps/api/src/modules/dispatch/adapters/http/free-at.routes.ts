// HTTP side of who is free at a chosen time (spec 2026-12-23-2115-who-is-free-later).
import { listTechsFreeAt as listTechsFreeAtRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { listTechsFreeAt } from "../../application/free-at";

export interface FreeAtRouteDeps {
  listTechsFreeAt: ReturnType<typeof listTechsFreeAt>;
}

export function mountFreeAtRoutes(app: Hono<AppEnv>, deps: FreeAtRouteDeps): void {
  mountRoute(app, listTechsFreeAtRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "job.assign");
    return { techs: await deps.listTechsFreeAt(caller.userId, query) };
  });
}
