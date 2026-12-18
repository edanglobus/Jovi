// Module: analytics. Monthly totals, insights, months archive, exports. Listens only, publishes nothing.
// This file is the only public door into the module. Other modules import from here only.
import type { AuditLog } from "../../platform/audit";
import type { Db } from "../../platform/db";
import { createHistoryMonthsRepo, createSettlementExportRepo } from "./adapters/db/archive.repo";
import { createMonthByAreaRepo } from "./adapters/db/areas.repo";
import { createMonthBreakdownsRepo } from "./adapters/db/breakdowns.repo";
import { createMonthlyGoalRepo, createMonthNumbersRepo } from "./adapters/db/month.repo";
import { createSettleUpsRepo } from "./adapters/db/settle-ups.repo";
import { createTechPayRepo } from "./adapters/db/tech-pay.repo";
import { createTimeZoneRepo } from "./adapters/db/time-zone.repo";
import { mountArchiveRoutes } from "./adapters/http/archive.routes";
import { mountExportRoutes } from "./adapters/http/export.routes";
import { mountExportCompareRoutes } from "./adapters/http/export-compare.routes";
import { mountInsightsRoutes } from "./adapters/http/insights.routes";
import { mountSettleUpRoutes } from "./adapters/http/settle-ups.routes";
import { mountTechPayRoutes } from "./adapters/http/tech-pay.routes";
import { exportCompare } from "./application/export-compare";
import { exportJobs } from "./application/export-jobs";
import { exportSettlement } from "./application/export-settlement";
import { exportTechPay } from "./application/export-tech-pay";
import { getMonthBreakdowns } from "./application/get-month-breakdowns";
import { getMonthByArea } from "./application/get-month-by-area";
import { getMonthInsights } from "./application/get-month-insights";
import { getSettleUp } from "./application/get-settle-up";
import { getTechPay } from "./application/get-tech-pay";
import { listHistoryMonths } from "./application/list-history-months";
import { listSettleUps } from "./application/list-settle-ups";
import type { JobListPort, SheetPort } from "./application/ports";
import { setMonthlyGoal } from "./application/set-monthly-goal";

export {
  mountArchiveRoutes,
  mountExportCompareRoutes,
  mountExportRoutes,
  mountInsightsRoutes,
  mountSettleUpRoutes,
  mountTechPayRoutes,
};

export function createAnalyticsModule(deps: {
  db: Db;
  /** The jobs module's searchJobs: the export reads the list only through its door. */
  searchJobs: JobListPort;
  spreadsheet: SheetPort;
  audit: AuditLog;
}) {
  const techPay = createTechPayRepo(deps.db);
  const months = createMonthNumbersRepo(deps.db);
  const settleUps = createSettleUpsRepo(deps.db);
  return {
    getMonthInsights: getMonthInsights({ months }),
    getMonthBreakdowns: getMonthBreakdowns({ breakdowns: createMonthBreakdownsRepo(deps.db) }),
    getMonthByArea: getMonthByArea({ areas: createMonthByAreaRepo(deps.db) }),
    setMonthlyGoal: setMonthlyGoal({ goals: createMonthlyGoalRepo(deps.db) }),
    exportJobs: exportJobs({
      searchJobs: deps.searchJobs,
      timeZones: createTimeZoneRepo(deps.db),
      sheets: deps.spreadsheet,
      audit: deps.audit,
    }),
    listHistoryMonths: listHistoryMonths({ months: createHistoryMonthsRepo(deps.db) }),
    exportSettlement: exportSettlement({
      settlements: createSettlementExportRepo(deps.db),
      sheets: deps.spreadsheet,
    }),
    listSettleUps: listSettleUps({ settleUps }),
    getSettleUp: getSettleUp({ settleUps }),
    getTechPay: getTechPay({ techPay }),
    exportTechPay: exportTechPay({ techPay, sheets: deps.spreadsheet }),
    exportCompare: exportCompare({
      months,
      searchJobs: deps.searchJobs,
      sheets: deps.spreadsheet,
      audit: deps.audit,
    }),
  };
}
