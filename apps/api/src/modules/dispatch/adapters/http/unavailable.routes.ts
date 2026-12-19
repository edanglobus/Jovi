// HTTP side of who is unavailable (spec 2026-12-15-0800-unavailable-mark).
import { listUnavailableTechs as listUnavailableTechsRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { listUnavailableTechs } from "../../application/availability";

export interface UnavailableRouteDeps {
  listUnavailableTechs: ReturnType<typeof listUnavailableTechs>;
}

export function mountUnavailableRoutes(app: Hono<AppEnv>, deps: UnavailableRouteDeps): void {
  mountRoute(app, listUnavailableTechsRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "job.view_all");
    const result = await deps.listUnavailableTechs(caller.userId, query.businessId);
    if (!result.ok) throw notFound("not_found", "Not found");
    return { techIds: result.value };
  });
}
