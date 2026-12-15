// HTTP side of the months archive and the Excel export of one settlement
// (spec 2026-12-15-0800-monthly-archive).
import {
  exportSettlement as exportSettlementRoute,
  listHistoryMonths as listHistoryMonthsRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, assertMember, mountRoute } from "../../../../platform/http";
import type { exportSettlement } from "../../application/export-settlement";
import type { listHistoryMonths } from "../../application/list-history-months";

export interface ArchiveRouteDeps {
  listHistoryMonths: ReturnType<typeof listHistoryMonths>;
  exportSettlement: ReturnType<typeof exportSettlement>;
}

/** The database's live check said "not a member" (removed since the token): same as the API's. */
async function notMemberIsNotFound<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AppError && error.code === "permission_denied") {
      throw notFound("not_found", "Not found");
    }
    throw error;
  }
}

export function mountArchiveRoutes(app: Hono<AppEnv>, deps: ArchiveRouteDeps) {
  mountRoute(app, listHistoryMonthsRoute, async ({ caller, query }) => {
    // Any member reads their own months; the database widens to the business by analytics.view_all.
    // The database checks the caller live first (a non-member is refused there, 404), then the
    // token's businesses are checked too before anything is answered.
    const months = await notMemberIsNotFound(() =>
      deps.listHistoryMonths(caller.userId, query.businessId),
    );
    assertMember(caller, query.businessId);
    return months;
  });

  mountRoute(app, exportSettlementRoute, async ({ caller, params, query }) => {
    // Same rule as getSettlement: the database answers not_found for another tech's settlement.
    assertCan(caller, query.businessId, "balance.view_own");
    const exported = await notMemberIsNotFound(() =>
      deps.exportSettlement(caller.userId, query.businessId, params.settlementId),
    );
    if (exported === null) throw notFound("not_found", "Not found");
    return exported;
  });
}
