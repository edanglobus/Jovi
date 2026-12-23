// HTTP side of settlements (spec 2026-12-14-0700-settlement).
import { closeSettlement as closeRoute, getSettlement, listSettlements } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type { SettlementsRepo } from "../../application/ports";
import type {
  closeSettlement,
  listSettlements as listUseCase,
} from "../../application/settlements";

export interface SettlementRouteDeps {
  settlements: SettlementsRepo;
  closeSettlement: ReturnType<typeof closeSettlement>;
  listSettlements: ReturnType<typeof listUseCase>;
}

const notFoundError = () => notFound("not_found", "Not found");

export function mountSettlementRoutes(app: Hono<AppEnv>, deps: SettlementRouteDeps) {
  mountRoute(app, closeRoute, async ({ caller, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "settlement.manage");
    const result = await deps.closeSettlement(caller.userId, body, {
      key: idempotencyKey,
      requestHash: requestHash(closeRoute.id, { body }),
    });
    if (result.ok) return result.value;
    switch (result.error) {
      case "nothing_to_settle":
        throw conflict("nothing_to_settle", "This tech has nothing left to settle");
      case "balance_changed":
        // No amount: the app reads the balance again.
        throw conflict("balance_changed", "The balance changed, so nothing was settled");
      case "idempotency_key_reused":
        throw conflict(
          "idempotency_key_reused",
          "This Idempotency-Key was used for another request. Make a new key for each action",
        );
    }
  });

  mountRoute(app, listSettlements, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "balance.view_own");
    const result = await deps.listSettlements(caller.userId, query);
    if (result.ok) return result.value;
    switch (result.error) {
      case "bad_cursor":
        throw validationFailed([{ path: "cursor", message: "This cursor is not from this list" }]);
      case "not_found":
        throw notFoundError();
    }
  });

  mountRoute(app, getSettlement, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "balance.view_own");
    const viewed = await deps.settlements.view(
      caller.userId,
      query.businessId,
      params.settlementId,
    );
    if (!viewed) throw notFoundError();
    return viewed;
  });
}
