// HTTP side of the ledger (spec 2026-12-14-0600-ledger-balance).
import { listBalances, listLedgerEntries } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { listLedgerEntries as listEntries } from "../../application/list-entries";
import type { LedgerRepo } from "../../application/ports";

export interface LedgerRouteDeps {
  ledger: LedgerRepo;
  listLedgerEntries: ReturnType<typeof listEntries>;
}

export function mountLedgerRoutes(app: Hono<AppEnv>, deps: LedgerRouteDeps) {
  mountRoute(app, listBalances, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "balance.view_own");
    return { balances: await deps.ledger.balances(caller.userId, query.businessId) };
  });

  mountRoute(app, listLedgerEntries, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "balance.view_own");
    const result = await deps.listLedgerEntries(caller.userId, query);
    if (result.ok) return result.value;
    switch (result.error) {
      case "bad_cursor":
        throw validationFailed([{ path: "cursor", message: "This cursor is not from this list" }]);
      case "not_found":
        throw notFound("not_found", "Not found");
    }
  });
}
