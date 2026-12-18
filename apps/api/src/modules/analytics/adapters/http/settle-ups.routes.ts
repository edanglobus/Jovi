// HTTP side of settle-ups (spec 2026-12-19-0130-phone-settle-ups). Read-only.
import { getSettleUp as getSettleUpRoute, listSettleUps as listSettleUpsRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getSettleUp } from "../../application/get-settle-up";
import type { listSettleUps } from "../../application/list-settle-ups";

export interface SettleUpRouteDeps {
  listSettleUps: ReturnType<typeof listSettleUps>;
  getSettleUp: ReturnType<typeof getSettleUp>;
}

export function mountSettleUpRoutes(app: Hono<AppEnv>, deps: SettleUpRouteDeps) {
  mountRoute(app, listSettleUpsRoute, async ({ caller, query }) => {
    // The token is checked first; the database checks again live and widens by balance.view_all.
    assertCan(caller, query.businessId, "balance.view_own");
    const result = await deps.listSettleUps(caller.userId, query);
    if (result.ok) return result.value;
    switch (result.error) {
      case "bad_cursor":
        throw validationFailed([{ path: "cursor", message: "This cursor is not from this list" }]);
      case "not_found":
        throw notFound("not_found", "Not found");
    }
  });

  mountRoute(app, getSettleUpRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "balance.view_own");
    const found = await deps.getSettleUp(caller.userId, query.businessId, params.settlementId);
    if (found === null) throw notFound("not_found", "Not found");
    return found;
  });
}
