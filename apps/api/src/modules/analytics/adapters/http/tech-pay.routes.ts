// HTTP side of tech pay: the payroll table and its Excel file (spec
// 2026-12-18-1931-web-reports-tech-pay). Owner-level, so unlike the month reads (any member, own
// numbers) the database's 42501 here means "no longer allowed" (403); "not a member" comes back
// as null (404).
import { exportTechPay as exportTechPayRoute, getTechPay as getTechPayRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { exportTechPay } from "../../application/export-tech-pay";
import type { getTechPay } from "../../application/get-tech-pay";

export interface TechPayRouteDeps {
  getTechPay: ReturnType<typeof getTechPay>;
  exportTechPay: ReturnType<typeof exportTechPay>;
}

export function mountTechPayRoutes(app: Hono<AppEnv>, deps: TechPayRouteDeps) {
  mountRoute(app, getTechPayRoute, async ({ caller, query }) => {
    // analytics.view_all here and live in the database.
    assertCan(caller, query.businessId, "analytics.view_all");
    const pay = await deps.getTechPay(caller.userId, query.businessId, query.month ?? null);
    if (pay === null) throw notFound("not_found", "Not found");
    return pay;
  });

  mountRoute(app, exportTechPayRoute, async ({ caller, body }) => {
    // The file is the payroll table, so it needs what the table needs too. Both are checked live
    // in the database too: analytics.view_all by the read, export.run by the audit door before
    // the file is built (42501: 403).
    assertCan(caller, body.businessId, "export.run");
    assertCan(caller, body.businessId, "analytics.view_all");
    const file = await deps.exportTechPay(caller.userId, body.businessId, body.month);
    if (file === null) throw notFound("not_found", "Not found");
    return file;
  });
}
